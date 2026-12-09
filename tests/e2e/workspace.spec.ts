import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { ingestRecords } from "../../lib/server/cve-index";
import { closeDatabase } from "../../lib/server/database";
import { researchFixtures } from "../research-fixtures";
const origin = "http://127.0.0.1:3100";
test.beforeAll(async ({ request }) => {
  test.setTimeout(180000);
  await ingestRecords(researchFixtures()); await closeDatabase();
  // Compile each development entry before timing interactive checks.
  for (const path of ["/", "/search", "/assistant", "/api/research/dashboard?days=30", "/api/research/catalog?days=365", "/api/status"]) {
    const response = await request.get(path, { timeout: 120000 }); expect(response.ok()).toBe(true);
  }
});
test.beforeEach(async ({ context }) => { await context.addInitScript(() => localStorage.setItem("vulnscope.privacy-notice-acknowledged", "yes")); });
async function openInventory(page: Page) { await page.goto("/inventory"); await expect(page.getByRole("dialog", { name: "Workspace tools" })).toBeVisible(); }
async function addAsset(page: Page, product: string) { await page.getByLabel("Vendor", { exact: true }).fill("Acme"); await page.getByLabel("Product", { exact: true }).fill(product); await page.getByRole("button", { name: "Add asset", exact: true }).click(); }

test("studio header opens tools without losing an AI draft and index supports keyboard search", async ({ page }) => {
  await page.goto("/assistant"); await expect(page.getByRole("heading", { name: "What would you like to investigate?" })).toBeVisible();
  const question = page.getByLabel("Your research question", { exact: true }); await question.fill("Which prerequisites should I verify?");
  await page.getByRole("button", { name: "Open product inventory", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Workspace tools" })).toBeVisible(); await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Workspace tools" })).toHaveCount(0); await expect(question).toHaveValue("Which prerequisites should I verify?");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "CVE Index", exact: true }).click();
  await expect(page.getByLabel("Search CVE index", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k"); await expect(page.getByLabel("Search CVE index", { exact: true })).toBeFocused();
  await page.getByLabel("Search CVE index", { exact: true }).fill("OpenSSL"); await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=OpenSSL/); await expect(page.getByLabel("Search CVE index", { exact: true })).toHaveValue("OpenSSL");
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link")).toHaveCount(3);
  await page.getByRole("link", { name: "VulnoScope home", exact: true }).click();
  const dashboardSearch = page.getByLabel("Search by product, CVE ID, or a word", { exact: true });
  await expect(dashboardSearch).toBeVisible();
  await page.keyboard.press("Control+k"); await expect(dashboardSearch).toBeFocused();
  await page.getByRole("link", { name: "VulnoScope home", exact: true }).focus();
  await page.keyboard.press("Meta+k"); await expect(dashboardSearch).toBeFocused();
});

test("invalid URL filters recover, result pages clamp, and same-page tools follow browser history", async ({ page }) => {
  await page.goto("/search?days=invalid&domain=invalid&severity=invalid&page=1.5");
  await expect(page.locator(".index-table tbody tr").first()).toBeVisible();
  await expect(page).toHaveURL(/\/search$/);
  await page.goto("/search?days=365&page=999"); await expect(page.locator(".index-pagination")).toContainText("Page 4 of 4"); await expect(page).toHaveURL(/page=4/);
  await page.goto("/"); await expect(page.getByRole("heading", { level: 1, name: /Find the risk that matters/ })).toBeVisible();
  await page.evaluate(() => history.pushState(null, "", "/?panel=inventory"));
  const dialog = page.getByRole("dialog", { name: "Workspace tools" }); await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Product inventory" }).focus(); await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("tab", { name: "Sources & method" })).toBeFocused(); await expect(dialog.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "tool-tab-sources"); await expect(page).toHaveURL(/panel=sources/);
  await page.goBack(); await expect(dialog).toHaveCount(0);
  await page.goForward(); await expect(dialog).toBeVisible(); await expect(dialog.getByRole("tab", { name: "Sources & method" })).toHaveAttribute("aria-selected", "true");
});

test("mobile CVE details contain focus and expose risk filters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/search?days=365");
  await expect(page.getByLabel("OWASP mapping filter")).toBeVisible();
  await page.getByLabel("OWASP mapping filter").selectOption("a01"); await expect(page).toHaveURL(/owasp=a01/);
  await page.locator(".index-table .cve-id").first().click();
  const detail = page.getByRole("dialog", { name: "CVE details" }); await expect(detail).toHaveAttribute("aria-modal", "true");
  await expect(detail.getByRole("heading", { level: 2 })).toBeFocused();
  await detail.getByRole("button", { name: "Close CVE details" }).focus(); await page.keyboard.press("Shift+Tab");
  expect(await detail.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  expect(await page.locator(".app-masthead").evaluate((element) => (element as HTMLElement).inert)).toBe(true);
  await page.keyboard.press("Escape"); await expect(detail).toHaveCount(0); await expect(page).not.toHaveURL(/cve=/);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  await expect(page.locator(".index-table .cve-id").first()).toBeFocused();
  await page.setViewportSize({ width: 1024, height: 900 }); await page.locator(".index-table .cve-id").first().click();
  await expect(page.getByRole("dialog", { name: "CVE details" })).toHaveAttribute("aria-modal", "true");
  await page.keyboard.press("Escape"); await expect(page.getByRole("dialog", { name: "CVE details" })).toHaveCount(0);
});

test("inventory edits, import failures, and malformed chat history recover cleanly", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem("vulnoscope.research-chats:guest", JSON.stringify([{ id: "broken", messages: [{}], contextIds: [] }])));
  await openInventory(page); await addAsset(page, "Widget");
  await page.getByRole("button", { name: "Edit Widget", exact: true }).click();
  const editor = page.getByRole("form", { name: "Edit Widget" }); await editor.getByLabel("Installed version").fill("2.0"); await editor.getByLabel("Environment").fill("Production"); await editor.getByRole("button", { name: "Save asset" }).click();
  await expect(page.locator(".asset-register")).toContainText("2.0");
  await page.getByLabel("Import inventory JSON", { exact: true }).setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{broken") });
  await expect(page.locator(".inventory-tools-content [role=alert]")).toBeVisible(); await expect(page.locator(".asset-register article")).toHaveCount(1);
  await page.reload(); await expect(page.locator(".asset-register")).toContainText("Production");
  await page.goto("/assistant"); await expect(page.getByRole("heading", { name: "What would you like to investigate?" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("dashboard has a home logo, automatically refreshes, and orders the feed newest first", async ({ page, context }) => {
  await page.clock.install();
  await page.goto("/"); await expect(page.getByRole("heading", { level: 1, name: /Find the risk that matters/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link")).toHaveCount(3);
  const data = await (await context.request.get("/api/research/dashboard?days=30")).json();
  await expect(page.locator(".briefing-records article")).toHaveCount(12); expect(data.summary.published).toBeGreaterThan(12);
  expect(await page.locator(".briefing-records .cve-id").allTextContents()).toEqual(data.latest.map((record: { id: string }) => record.id));
  const times = data.latest.map((record: { lastModified: string }) => Date.parse(record.lastModified)); expect(times).toEqual([...times].sort((a, b) => b - a));
  await expect(page.getByRole("group", { name: "Publication period" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Open domain library/ })).toHaveCount(0); await expect(page.locator(".research-hero, .summary-grid")).toHaveCount(0);
  await expect(page.locator(".technology-card")).toHaveCount(10); await expect(page.getByRole("heading", { name: "Choose the path that fits your question." })).toBeVisible(); await expect(page.getByRole("link", { name: /Check my products/ })).toBeVisible(); await page.locator(".risk-rubric summary").click(); await expect(page.locator(".risk-rubric dl")).toBeVisible(); await expect(page.locator(".risk-rubric")).toContainText("9.0");
  let release!: () => void; let pendingRefreshRequests = 0;
  await page.route("**/api/research/dashboard**", async (route) => { pendingRefreshRequests++; await new Promise<void>((resolve) => { release = resolve; }); await route.fulfill({ json: data }); });
  await expect(page.getByRole("link", { name: "VulnoScope home", exact: true })).toHaveAttribute("href", "/");
  await expect(page.locator(".app-masthead").getByRole("button", { name: /refresh/i })).toHaveCount(0);
  await page.clock.fastForward(60000);
  await expect(page.locator(".feed-live")).toContainText("Refreshing"); await expect(page.locator(".briefing-records article")).toHaveCount(12);
  await expect.poll(() => Boolean(release)).toBe(true);
  // Resume events must not duplicate an in-flight request. Release it before
  // the service's 45-second timeout rather than simulating a stalled server.
  await page.clock.fastForward(30000); await page.evaluate(() => window.dispatchEvent(new Event("online"))); expect(pendingRefreshRequests).toBe(1);
  release(); await expect(page.locator(".feed-live")).toHaveText("FROM THE COLLECTION");
  await page.unroute("**/api/research/dashboard**");
  let automaticRefreshes = 0;
  await page.route("**/api/research/dashboard**", (route) => { automaticRefreshes++; return route.fulfill({ json: data }); });
  await page.clock.fastForward(30000); await expect.poll(() => automaticRefreshes).toBe(1);
  await expect(page.locator(".feed-live")).toHaveText("FROM THE COLLECTION"); await expect(page.locator(".briefing-records article")).toHaveCount(12);
  await page.unroute("**/api/research/dashboard**");
  await page.locator(".technology-card").filter({ hasText: "Databases" }).getByRole("link", { name: "Databases", exact: true }).click(); await expect(page).toHaveURL(/domain=databases/); await expect(page.locator(".index-results-heading h2")).toHaveText("Databases");
  await page.getByRole("button", { name: "7 days", exact: true }).click(); await expect(page).toHaveURL(/days=7/);
});

test("dashboard reuses unchanged responses, pauses while hidden or offline, and preserves rows after a failed refresh", async ({ page, context }) => {
  const data = await (await context.request.get("/api/research/dashboard?days=30")).json();
  await page.clock.install(); let requests = 0; let fail = false; const validators: string[] = [];
  await page.route("**/api/research/dashboard**", (route) => {
    requests++; const validator = route.request().headers()["if-none-match"] || ""; validators.push(validator);
    if (fail) return route.fulfill({ status: 503, json: { error: "Temporary test interruption" } });
    if (validator) return route.fulfill({ status: 304, headers: { etag: '"fixture-snapshot"' }, body: "" });
    return route.fulfill({ json: data, headers: { etag: '"fixture-snapshot"' } });
  });
  await page.goto("/"); await expect(page.locator(".briefing-records article")).toHaveCount(12);
  await expect(page.locator(".feed-live")).toHaveText("FROM THE COLLECTION");
  // Development Strict Mode can abort an initial request before remounting the effect.
  const initialRequests = requests;
  await page.clock.fastForward(60000); await expect.poll(() => requests).toBe(initialRequests + 1); expect(validators[initialRequests]).toBe('"fixture-snapshot"');
  await expect(page.locator(".feed-live")).toHaveText("FROM THE COLLECTION"); await expect(page.locator(".briefing-records article")).toHaveCount(12);
  await context.setOffline(true); await page.clock.fastForward(60000); expect(requests).toBe(initialRequests + 1);
  await context.setOffline(false); await expect.poll(() => requests).toBe(initialRequests + 2);
  await expect(page.locator(".feed-live")).toHaveText("FROM THE COLLECTION");
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.clock.fastForward(60000); expect(requests).toBe(initialRequests + 2);
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" }); document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(() => requests).toBe(initialRequests + 3);
  await expect(page.locator(".feed-live")).toHaveText("FROM THE COLLECTION");
  fail = true; await page.clock.fastForward(60000); await expect(page.locator(".error-state")).toContainText("Temporary test interruption");
  await expect(page.locator(".briefing-records article")).toHaveCount(12);
  fail = false; await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".error-state")).toHaveCount(0); await expect(page.locator(".briefing-records article")).toHaveCount(12);
});

test("index search, sorting, pagination, detail state, bookmarks, and AI context transfer", async ({ page }) => {
  await page.route("**/api/status", (route) => route.fulfill({ json: { providers: { gemini: true, claude: false } } }));
  let sent: { contextIds?: string[] } = {};
  await page.route("**/api/assistant", async (route) => { sent = route.request().postDataJSON(); await route.fulfill({ json: { answer: "NVD evidence\nThis is a mocked test answer.\nVendor advisory evidence\nUnavailable.\nGeneral guidance\nVerify the cited record.", provider: "Test provider", sources: (sent.contextIds || []).map((id) => ({ id, url: `https://nvd.nist.gov/vuln/detail/${id}` })), advisories: [] } }); });
  await page.goto("/search?days=365"); await expect(page.locator(".index-table tbody tr")).toHaveCount(20);
  await page.getByLabel("Sort results", { exact: true }).selectOption("severity"); await expect(page).toHaveURL(/sort=severity/);
  await page.getByRole("button", { name: "Next results page", exact: true }).click(); await expect(page).toHaveURL(/page=2/); await expect(page.locator(".index-pagination")).toContainText("Page 2");
  const first = page.locator(".index-table tbody tr").first(); const id = (await first.locator(".cve-id").innerText()).trim();
  await first.locator(".cve-id").click(); await expect(page.getByRole("complementary", { name: "CVE details" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Description", exact: true })).toBeVisible(); await expect(page.getByRole("heading", { name: "Attack scenario", exact: true })).toBeAttached();
  await page.getByRole("button", { name: "Bookmark", exact: true }).click(); await expect(page.getByRole("button", { name: "Bookmarked", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close CVE details", exact: true }).click(); await expect(page).not.toHaveURL(/cve=/); await expect(page).toHaveURL(/page=2/); await expect(page).toHaveURL(/sort=severity/); await expect(first.locator(".cve-id")).toHaveText(id);
  await page.reload(); await expect(page.getByRole("button", { name: `Remove bookmark for ${id}`, exact: true })).toBeVisible();
  await page.locator(".index-table tbody tr input[type=checkbox]").nth(0).check(); await page.locator(".index-table tbody tr input[type=checkbox]").nth(1).check(); await page.getByRole("link", { name: "Compare with AI", exact: true }).click();
  await expect(page.locator(".attached-cve")).toHaveCount(2); await expect(page.getByLabel("Your research question", { exact: true })).toContainText("Compare these vulnerabilities");
  await page.getByRole("button", { name: "Send research question", exact: true }).click(); await expect(page.locator(".message-assistant")).toContainText("mocked test answer"); expect(sent.contextIds).toHaveLength(2);
  await expect(page.locator(".chat-citations a")).toHaveCount(2); await page.getByRole("button", { name: "New conversation", exact: true }).click(); await expect(page.locator(".attached-cve")).toHaveCount(0); await page.locator(".conversation-history summary").click(); await expect(page.locator(".thread-list button")).toHaveCount(1); await expect(page.locator(".thread-list button").first()).toBeVisible(); await page.locator(".thread-list button").first().click(); await expect(page.locator(".message-assistant")).toContainText("mocked test answer"); await expect(page.locator(".attached-cve")).toHaveCount(2);
});

test("domain, severity, search, OWASP mapping, and missing-data controls work together", async ({ page }) => {
  await page.goto("/search?days=365"); await page.getByLabel("Search CVE index", { exact: true }).fill("PostgreSQL"); await page.locator(".index-search").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=PostgreSQL/); await expect(page.locator(".index-table tbody tr")).toHaveCount(7);
  await page.getByLabel("Severity filter", { exact: true }).selectOption("Low"); await expect(page.locator(".index-table tbody tr")).toHaveCount(7);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click(); await page.getByRole("button", { name: "Explore A01 records", exact: true }).click(); await expect(page).toHaveURL(/owasp=a01/); await expect(page).not.toHaveURL(/q=PostgreSQL/);
  await page.locator(".index-table .cve-id").first().click(); await expect(page.locator(".owasp-context")).toContainText("Broken Access Control");
  await page.goto("/search?days=365&cve=CVE-2026-40004"); await expect(page.getByRole("heading", { name: "CVSS assessment", exact: true })).toBeAttached(); await expect(page.locator(".detail-content")).toContainText("CVSS vector unavailable"); await expect(page.locator(".detail-content")).toContainText("Remediation guidance unavailable");
});

test("responsive studio navigation, dark and bright themes, and provider configuration states", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto("/"); await expect(page.locator(".briefing-records article")).toHaveCount(12); await expect(page.locator(".technology-map")).toBeVisible();
  await page.screenshot({ path: "test-results/research-dashboard-desktop.png", fullPage: true });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light"); await page.getByRole("button", { name: "Switch to dark theme", exact: true }).click(); await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-theme", "dark"); await page.getByRole("button", { name: "Switch to light theme", exact: true }).click(); await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-theme", "light"); await page.getByRole("button", { name: "Switch to dark theme", exact: true }).click();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/", "/search?days=365", "/assistant"]) { await page.goto(path); await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible(); if (path === "/") await expect(page.locator(".briefing-records article")).toHaveCount(12); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
  }
  await expect(page.getByText("Connect a research provider", { exact: true })).toBeVisible(); await expect(page.getByRole("button", { name: "Send research question", exact: true })).toBeDisabled();
  await page.screenshot({ path: "test-results/research-ai-mobile-dark.png", fullPage: true }); expect(errors).toEqual([]);
});

test("loading, service-error recovery, and empty results remain actionable", async ({ page }) => {
  let fail = true; await page.route("**/api/research/dashboard**", async (route) => { if (fail) await route.fulfill({ status: 503, json: { error: "Test outage: retry the research service." } }); else await route.continue(); });
  await page.goto("/"); await expect(page.locator(".error-state[role=alert]")).toContainText("Test outage"); fail = false; await page.getByRole("button", { name: "Retry", exact: true }).click(); await expect(page.locator(".error-state[role=alert]")).toHaveCount(0); await expect(page.locator(".briefing-records article")).toHaveCount(12);
  await page.goto("/search?q=does-not-exist&days=365"); await expect(page.getByRole("heading", { name: "No records match this view." })).toBeVisible();
});

test("accounts preserve guest inventory, shared data, permissions, and conflict recovery in the tools dialog", async ({ page, context, browser }) => {
  await openInventory(page); await addAsset(page, "Guest private"); await expect(page.getByText("Acme / Guest private", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Account & team", exact: true }).click(); await page.getByRole("button", { name: "Create an account", exact: true }).click();
  const password = "a secure test passphrase"; const email = `owner-${Date.now()}@example.test`;
  await page.getByLabel("Your name", { exact: true }).fill("Test owner"); await page.getByLabel("Email", { exact: true }).fill(email); await page.getByLabel("Password", { exact: true }).fill(password); await page.getByRole("button", { name: "Create account", exact: true }).click(); await expect(page.getByLabel("Active workspace")).toBeVisible();
  const session = await (await context.request.get("/api/auth/session")).json(); const id = session.workspaces[0].id;
  await page.getByRole("tab", { name: "Product inventory", exact: true }).click(); await expect(page.getByText("Acme / Guest private", { exact: true })).toHaveCount(0); await addAsset(page, "Shared widget");
  await expect.poll(async () => (await (await context.request.get(`/api/workspaces/${id}/document`)).json()).document.inventory.length).toBe(1);
  const other = await browser.newContext();
  try {
    const viewerEmail = `viewer-${Date.now()}@example.test`; expect((await other.request.post(`${origin}/api/auth/register`, { headers: { origin }, data: { name: "Viewer", email: viewerEmail, password } })).status()).toBe(201);
    const invitation = await (await context.request.post(`/api/workspaces/${id}/invitations`, { headers: { origin }, data: { email: viewerEmail, role: "viewer" } })).json(); expect((await other.request.post(`${origin}/api/workspaces/accept`, { headers: { origin }, data: { token: invitation.token } })).status()).toBe(200);
    const document = await (await other.request.get(`${origin}/api/workspaces/${id}/document`)).json(); expect(document.document.inventory[0].product).toBe("Shared widget");
    expect((await other.request.put(`${origin}/api/workspaces/${id}/document`, { headers: { origin }, data: { ...document, document: { ...document.document, inventory: [] } } })).status()).toBe(403);
    await context.request.put(`/api/workspaces/${id}/document`, { headers: { origin }, data: { ...document, document: { ...document.document, inventory: [...document.document.inventory, { ...document.document.inventory[0], id: "remote-asset", product: "Remote widget" }] } } });
    await addAsset(page, "Pending widget"); await page.getByRole("tab", { name: "Account & team", exact: true }).click(); await expect(page.getByRole("heading", { name: "Your edits need review", exact: true })).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Reload shared copy", exact: true }).click(); await expect(page.getByRole("heading", { name: "Your edits need review", exact: true })).toHaveCount(0); await page.getByRole("button", { name: "Sign out", exact: true }).click(); await expect(page.getByRole("heading", { name: "Welcome back.", exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Product inventory", exact: true }).click(); await expect(page.getByText("Acme / Guest private", { exact: true })).toBeVisible(); await expect(page.getByText("Acme / Shared widget", { exact: true })).toHaveCount(0);
  } finally { await other.close(); }
});
