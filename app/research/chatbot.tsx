"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCloudWorkspace } from "@/app/components/workspace-provider";
import { Modal } from "@/app/research/utility-panel";
import Icon from "@/app/research/research-icon";
import { LoadingState, SeverityBadge } from "@/app/research/primitives";
import { chatbotHref, chatbotParams, indexHref, researchDate, researchHref, type ResearchRecord, type ResearchResults } from "@/lib/models/research";
import { useBookmarks, useResearchData } from "@/lib/viewmodels/use-research";
import { parseResearchHistory, researchMessageSchema, type ResearchMessage as Message, type ResearchThread as Thread } from "@/lib/models/research-chat";
const prompts = [
  { icon: "layers", title: "Understand the vulnerability", text: "Explain the attached vulnerabilities in plain language. Cite the evidence and identify what is not known." },
  { icon: "shield", title: "Assess applicability", text: "What product versions, configuration requirements, and documented prerequisites should I verify to assess whether my deployment is affected?" },
  { icon: "sliders", title: "Find a defensive path", text: "Summarize available vendor patches and mitigations for the attached CVEs. Cite vendor evidence and clearly identify missing remediation guidance." },
  { icon: "network", title: "Connect the dots", text: "Compare the attached CVEs: affected components, severity, prerequisites, and potential impact. Separate facts from inference." },
];
function AttachContext({ ids, attach, onClose }: { ids: string[]; attach: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState(""); const [submitted, setSubmitted] = useState(""); const data = useResearchData<ResearchResults>(`/api/research/catalog?days=365&q=${encodeURIComponent(submitted)}`); const bookmarks = useBookmarks();
  return <Modal title="Attach CVE context" onClose={onClose}><div className="attach-context-content"><p>Choose up to five public CVE records. Product inventories and private team notes are not attached automatically.</p><form className="attach-search" onSubmit={(event) => { event.preventDefault(); setSubmitted(query.trim()); }}><input aria-label="Find CVE context" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={120} placeholder="CVE identifier, product, or vendor" /><button className="button primary">Find</button></form>{/^CVE-\d{4}-\d{4,}$/i.test(query.trim()) && <button className="button secondary" disabled={ids.length >= 5 || ids.includes(query.trim().toUpperCase())} onClick={() => attach(query.trim().toUpperCase())}>Attach {query.trim().toUpperCase()} from NVD</button>}
    {bookmarks.entries.length > 0 && <div className="attach-bookmarks"><span className="eyebrow">YOUR BOOKMARKS</span>{bookmarks.entries.slice(0, 5).map((entry) => <button key={entry.id} disabled={ids.includes(entry.id) || ids.length >= 5} onClick={() => attach(entry.id)}><Icon name="bookmark" size={14} />{entry.id}<Icon name="plus" size={13} /></button>)}</div>}
    {data.loading ? <LoadingState /> : data.error ? <p className="error-copy" role="alert">{data.error}</p> : <div className="attach-record-list">{data.data?.records.map((record) => <button key={record.id} disabled={ids.includes(record.id) || ids.length >= 5} onClick={() => attach(record.id)}><div><strong>{record.id}</strong><small>{record.products[0] || "Product unspecified"}</small></div><SeverityBadge severity={record.severity} /><Icon name={ids.includes(record.id) ? "check" : "plus"} size={16} /></button>)}{!data.data?.records.length && <p>No collected records match. Enter an exact CVE identifier to attach a record directly from NVD.</p>}</div>}
    </div></Modal>;
}
function ContextCard({ id, remove, disabled }: { id: string; remove: () => void; disabled: boolean }) {
  const { data, error, loading } = useResearchData<ResearchRecord>(`/api/research/record/${id}`);
  return <article className="attached-cve"><div className="context-cve-icon"><Icon name="layers" size={17} /></div><div><Link href={indexHref({}, id)}>{id}</Link><span>{loading ? "Retrieving record…" : error ? "Record unavailable · verify identifier" : data?.products[0] || "Affected product unspecified"}</span></div>{data && <SeverityBadge severity={data.severity} />}<button className="icon-button" disabled={disabled} aria-label={`Remove ${id} from context`} onClick={remove}><Icon name="close" size={13} /></button></article>;
}
export default function Chatbot() {
  const pathname = usePathname();
  const params = useSearchParams();
  const available = pathname === "/" || pathname === "/results";
  const open = available && params.get("chat") === "1";
  const ids = params.get("chatCves") || "";
  const prompt = params.get("chatQuestion") || "";
  const cloud = useCloudWorkspace();
  const [contextIds, setContextIds] = useState<string[]>([]); const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]); const [threads, setThreads] = useState<Thread[]>([]); const [threadId, setThreadId] = useState(""); const [asking, setAsking] = useState(false); const [error, setError] = useState(""); const [retryQuestion, setRetryQuestion] = useState(""); const [attachOpen, setAttachOpen] = useState(false);
  const [providers, setProviders] = useState<{ gemini: boolean; claude: boolean } | null>(null); const [connectionError, setConnectionError] = useState(""); const [connectionRevision, setConnectionRevision] = useState(0);
  const bottom = useRef<HTMLDivElement>(null); const input = useRef<HTMLTextAreaElement>(null); const abort = useRef<AbortController | null>(null); const honeypot = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const session = useRef<{ storage: string; request: string } | null>(null);
  const storageKey = `vulnoscope.research-chats:${cloud.active?.id || "guest"}`;
  useEffect(() => {
    if (!open && !session.current) return;
    const request = JSON.stringify([ids, prompt]);
    const hasNewContext = open && Boolean(ids || prompt) && session.current?.request !== request;
    if (session.current?.storage === storageKey && !hasNewContext) return;
    session.current = { storage: storageKey, request };
    const requested = [...new Set(ids.split(",").map((id) => id.trim().toUpperCase()).filter((id) => /^CVE-\d{4}-\d{4,}$/.test(id)))].slice(0, 5);
    abort.current?.abort(); setAsking(false); setAttachOpen(false); let saved: Thread[] = [];
    try { saved = parseResearchHistory(localStorage.getItem(storageKey) || "[]"); } catch { /* Start with an empty local history. */ }
    setThreads(saved); const next = !requested.length && !prompt ? saved[0] : null;
    setThreadId(next?.id || crypto.randomUUID()); setMessages(next?.messages || []); setContextIds(next?.contextIds || requested); setQuestion(prompt.slice(0, 1200)); setError(""); setRetryQuestion("");
  }, [ids, open, prompt, storageKey]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (open) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      panel.current?.focus({ preventScroll: true });
    } else if (previousFocus.current) {
      const target = previousFocus.current;
      previousFocus.current = null;
      const canRestoreFocus = target !== document.body && target.isConnected && target.getClientRects().length && !target.closest("[inert]");
      (canRestoreFocus ? target : launcher.current)?.focus({ preventScroll: true });
    }
  }, [open]);
  useEffect(() => { if (!open) return; const controller = new AbortController(); fetch("/api/status", { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) }).then(async (response) => { if (!response.ok) throw new Error("Provider configuration status is unavailable."); return response.json(); }).then((result) => { setProviders(result.providers); setConnectionError(""); }).catch((failure) => { if (!controller.signal.aborted) setConnectionError(failure.message); }); return () => controller.abort(); }, [connectionRevision, open]);
  useEffect(() => { if (open && messages.length) bottom.current?.scrollIntoView({ behavior: "instant", block: "nearest" }); }, [messages.length, asking, open]);
  const ready = providers?.gemini || providers?.claude;
  const provider = providers?.gemini ? "Gemini" : providers?.claude ? "Claude" : "";
  const connectionLabel = connectionError ? "Connection unavailable" : provider ? `${provider} configured` : providers ? "Provider unavailable" : "Checking connection";
  function openChat() {
    window.history.pushState(null, "", chatbotHref(new URLSearchParams(location.search), "", "", location.pathname));
  }
  function closeChat() {
    setAttachOpen(false);
    const params = new URLSearchParams(location.search);
    chatbotParams.forEach((key) => params.delete(key));
    window.history.replaceState(null, "", researchHref(location.pathname, params) + location.hash);
  }
  function persist(nextMessages: Message[]) {
    const thread: Thread = { id: threadId, title: nextMessages.find((message) => message.role === "user")?.text.slice(0, 65) || "New research", updatedAt: new Date().toISOString(), contextIds, messages: nextMessages.slice(-60) };
    const next = [thread, ...threads.filter((item) => item.id !== threadId)].slice(0, 20); setThreads(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { setError("This conversation could not be saved in browser storage. You can still continue this session."); }
  }
  async function send(retry = false) {
    const text = (retry ? retryQuestion : question).trim(); if (!text || asking || text.length > 1200) return;
    if (!ready) { setError("Connect a research provider before sending a question."); return; }
    const prior = retry && messages.at(-1)?.role === "user" ? messages.slice(0, -1) : messages;
    const next: Message[] = [...prior, { role: "user", text }]; setMessages(next); setQuestion(""); setAsking(true); setError(""); setRetryQuestion(text); persist(next);
    const controller = new AbortController(); abort.current = controller;
    try {
      const response = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text, contextIds, history: prior.slice(-6).map(({ role, text: content }) => ({ role, text: content.slice(0, 1500) })), website: honeypot.current?.value || "" }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "The research provider could not answer. Please retry.");
      if (controller.signal.aborted) return;
      const checked = researchMessageSchema.safeParse({ role: "assistant", text: result.answer, provider: result.provider, sources: result.sources, advisories: result.advisories, weaknessSources: result.weaknessSources });
      if (!checked.success) throw new Error("The provider returned an incomplete response. Retry your question.");
      const answer = checked.data;
      const complete = [...next, answer]; setMessages(complete); persist(complete); setRetryQuestion("");
    } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "The request could not be completed."); }
    finally { if (!controller.signal.aborted) { setAsking(false); input.current?.focus({ preventScroll: true }); } }
  }
  function newThread() { if (asking) return; setThreadId(crypto.randomUUID()); setMessages([]); setContextIds([]); setQuestion(""); setError(""); setRetryQuestion(""); }
  function openThread(thread: Thread) { if (asking) return; setThreadId(thread.id); setMessages(thread.messages); setContextIds(thread.contextIds); setError(""); setRetryQuestion(""); }
  function clearHistory() { if (asking) return; try { localStorage.removeItem(storageKey); } catch { /* Session history can still be cleared. */ } setThreads([]); newThread(); }
  if (!available) return null;

  return <>
    <button ref={launcher} type="button" className="chatbot-launcher" hidden={open} aria-expanded={open} aria-controls="vulnoscope-chatbot" onClick={openChat}>
      <Icon name="chat" size={21} />Zen
    </button>
    <aside ref={panel} id="vulnoscope-chatbot" className="chatbot-panel" role="dialog" aria-labelledby="chatbot-title" tabIndex={-1} hidden={!open} onKeyDown={(event) => {
      if (event.key === "Escape") { event.stopPropagation(); closeChat(); }
    }}>
      <header className="chatbot-header">
        <span className="chatbot-mark"><Icon name="chat" size={22} /></span>
        <div><h2 id="chatbot-title">Zen</h2><p>{connectionLabel}</p></div>
        <button type="button" className="icon-button" aria-label="Close Zen" onClick={closeChat}><Icon name="close" size={20} /></button>
      </header>
    <div className="chatbot-body"><aside className="conversation-sidebar"><button className="button secondary new-conversation" disabled={asking} onClick={newThread}><Icon name="plus" size={16} />New conversation</button><details className="conversation-history"><summary><Icon name="clock" size={16} />Research history<span>{threads.length}</span></summary><div className="history-popover">{threads.length ? <div className="thread-list">{threads.map((thread) => <button key={thread.id} className={threadId === thread.id ? "active" : ""} disabled={asking} onClick={(event) => { openThread(thread); const history = event.currentTarget.closest("details"); history?.removeAttribute("open"); history?.querySelector<HTMLElement>("summary")?.focus(); }}><Icon name="layers" size={14} /><span>{thread.title}<small>{researchDate(thread.updatedAt)} · {thread.contextIds.length} attached CVEs</small></span></button>)}</div> : <p className="history-empty">Your conversations will appear here. History stays in this browser and workspace.</p>}<div className="chat-history-foot"><button onClick={clearHistory} disabled={asking || !threads.length}>Clear local chat history</button><span>Up to 20 conversations · local storage</span></div></div></details></aside>
      <section className="chat-workspace" aria-label="Chat conversation">
        <div className="attached-context-section"><div className="context-section-heading"><span>ATTACHED CONTEXT <b>{contextIds.length} / 5</b></span><button disabled={asking || contextIds.length >= 5} onClick={() => setAttachOpen(true)}><Icon name="plus" size={13} />Add CVE context</button></div>{contextIds.length ? <div className="attached-cves">{contextIds.map((id) => <ContextCard key={id} id={id} disabled={asking} remove={() => setContextIds((current) => current.filter((value) => value !== id))} />)}</div> : null}</div>
        {(providers && !ready || connectionError) && <div className="connection-notice" role="status"><Icon name="warning" size={18} /><div><strong>{connectionError || "Connect a research provider"}</strong><p>You can draft a question while the chat service is unavailable.</p></div><button className="text-link" onClick={() => setConnectionRevision((n) => n + 1)}>Check connection</button></div>}
        <div className="chat-scroll" aria-live="polite" aria-relevant="additions text">{!messages.length ? <div className="chat-welcome"><h3>What would you like to investigate?</h3><p>Ask about a CVE, affected versions, or available fixes.</p><div className="suggestion-grid">{prompts.map((prompt) => <button key={prompt.title} onClick={() => { setQuestion(prompt.text); input.current?.focus(); }}><Icon name={prompt.icon} size={18} /><span>{prompt.title}</span><Icon name="arrow" size={14} /></button>)}</div></div> : <div className="chat-messages">{messages.map((message, index) => <article className={`chat-message message-${message.role}`} key={`${threadId}-${index}`}><span className="message-avatar"><Icon name={message.role === "assistant" ? "spark" : "user"} size={16} /></span><div><div className="message-byline"><strong>{message.role === "assistant" ? "Zen" : "You"}</strong>{message.provider && <span>{message.provider}</span>}</div><div className="message-text">{message.text.split("\n").map((line, i) => /^(?:#{1,3}\s*)?(?:\*\*)?(NVD evidence|Vendor advisory evidence|General guidance|Inference|Illustrative scenario)(?:\*\*)?:?$/i.test(line.trim()) ? <h3 key={i}>{line.replace(/[#*]/g, "")}</h3> : <p key={i}>{line || "\u00a0"}</p>)}</div>{message.sources && <div className="chat-citations"><span>RECORDS CONSULTED</span>{message.sources.map((source) => <a href={source.url} key={source.id} target="_blank" rel="noreferrer">{source.id}<Icon name="external" size={10} /></a>)}{message.advisories?.map((source) => <a href={source.url} key={source.url} target="_blank" rel="noreferrer" title={`Retrieved ${researchDate(source.retrievedAt, true)}`}>{new URL(source.url).hostname}<Icon name="external" size={10} /></a>)}{message.weaknessSources?.map((source) => <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.id}<Icon name="external" size={10} /></a>)}</div>}</div></article>)}</div>}
          {asking && <div className="assistant-thinking" role="status"><Icon name="spark" size={18} className="pulse" /><span>Retrieving public records and reviewing the evidence…</span><i /><i /><i /></div>}
          {error && <div className="chat-error" role="alert"><Icon name="warning" size={17} /><div><strong>Research paused</strong><p>{error}</p><div className="workspace-actions">{retryQuestion && <button className="button secondary" disabled={asking} onClick={() => void send(true)}>Retry question</button>}<button className="text-link" onClick={() => { setQuestion(retryQuestion); setError(""); input.current?.focus(); }}>Edit question</button><button className="text-link" onClick={() => setConnectionRevision((n) => n + 1)}>Check connection</button></div></div></div>}<div ref={bottom} />
        </div>
        <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}><label htmlFor="research-question" className="sr-only">Your research question</label><textarea ref={input} id="research-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={contextIds.length ? "What would you like to understand about these CVEs?" : "Ask a vulnerability research question…"} maxLength={1200} rows={2} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} /><input ref={honeypot} name="website" className="sr-only" tabIndex={-1} autoComplete="off" aria-hidden="true" /><div className="composer-bottom"><div><small>{question.length} / 1,200</small><button className="button primary" disabled={asking || !question.trim() || !ready} aria-label="Send research question"><Icon name="send" size={15} />Send</button></div></div></form><p className="chat-privacy-note">The connected provider receives your messages and attached CVEs.</p>
      </section>
    </div>
    </aside>
    {open && attachOpen && <AttachContext ids={contextIds} attach={(id) => setContextIds((items) => [...new Set([...items, id])].slice(0, 5))} onClose={() => setAttachOpen(false)} />}
  </>;
}
