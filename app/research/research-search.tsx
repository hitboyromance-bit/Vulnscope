"use client";

import { useEffect, useRef } from "react";
import Icon from "@/app/research/research-icon";

type SearchProps = {
  className: string;
  label: string;
  placeholder: string;
  buttonLabel: string;
  value: string;
  onChange: (value: string) => void;
  onSearch: (query: string) => void;
};

export default function ResearchSearch({ buttonLabel, className, label, onChange, onSearch, placeholder, value }: SearchProps) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
      const field = input.current;
      if (!field || field.closest("[inert]")) return;
      event.preventDefault();
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: "center", inline: "nearest" });
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  return (
    <form className={`research-search ${className}`} role="search" onSubmit={(event) => {
      event.preventDefault();
      onSearch(value.trim());
    }}>
      <label className="research-search-field">
        <Icon name="search" size={21} />
        <span className="sr-only">{label}</span>
        <input ref={input} name="q" type="search" value={value} placeholder={placeholder} maxLength={120} aria-keyshortcuts="Control+K Meta+K" onChange={(event) => onChange(event.target.value)} />
      </label>
      <button type="submit" className="button primary">{buttonLabel}<Icon name="arrow" size={16} /></button>
    </form>
  );
}
