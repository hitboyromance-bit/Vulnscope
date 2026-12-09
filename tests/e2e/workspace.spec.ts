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

test("Zen preserves a draft and dashboard search opens the results page", async ({ page }) => {
  await page.goto("/");
  const launcher = page.getByRole("button", { name: "Zen", exact: true });
  const chatbot = page.getByRole("dialog", { name: "Zen" });
  const results = page.getByRole("region", { name: "CVE results" });
  const overview = page.getByRole("region", { name: "Browse by technology" });
  await expect(overview).toBeVisible();
  await expect(page.getByRole("link", { name: "CVE results", exact: true })).toHaveCount(0);
  await launcher.click();
  await expect(chatbot).toBeVisible();
  await expect(page.getByRole("heading", { name: "Search vulnerabilities" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What would you like to investigate?" })).toBeVisible();
  const question = page.getByLabel("Your research question", { exact: true }); await question.fill("Which prerequisites should I verify?");
  await page.getByRole("button", { name: "Open product inventory", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Workspace tools" })).toBeVisible(); await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Workspace tools" })).toHaveCount(0); await expect(question).toHaveValue("Which prerequisites should I verify?");
  await chatbot.getByRole("button", { name: "Close Zen" }).click();
  await expect(chatbot).toBeHidden();
  await expect(launcher).toBeFocused();
  await launcher.press("Enter");
  await expect(question).toHaveValue("Which prerequisites should I verify?");
  await question.press("Escape");
  await expect(chatbot).toBeHidden();
  const dashboardSearch = page.getByLabel("Search by product, CVE ID, or a word", { exact: true });
  await expect(dashboardSearch).toBeVisible();
  await page.getByRole("heading", { name: "Latest updates" }).scrollIntoViewIfNeeded();
  await page.keyboard.press("Control+k"); await expect(dashboardSearch).toBeFocused();
  await expect(dashboardSearch).toBeInViewport();
  await dashboardSearch.fill("OpenSSL"); await dashboardSearch.press("Enter");
  await expect(page).toHaveURL(/\/results\?q=OpenSSL$/);
  await expect(results).toBeVisible();
  await expect(overview).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveCount(1);
  await expect(dashboardSearch).toHaveValue("OpenSSL");
  await page.goBack();
  await expect(results).toHaveCount(0);
  await expect(overview).toBeVisible();
  await page.goForward();
  await expect(dashboardSearch).toHaveValue("OpenSSL");
  await page.getByRole("link", { name: "VulnoScope home", exact: true }).focus();
  await page.keyboard.press("Meta+k"); await expect(dashboardSearch).toBeFocused();

  const sidebar = page.locator(".app-masthead");
  expect(await sidebar.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThan(90);
  await expect(page.getByRole("button", { name: /expand sidebar|collapse sidebar/i })).toHaveCount(0);
  await expect(sidebar.getByRole("link")).toHaveCount(1);
  await page.reload();
  await expect(results).toBeVisible();
  await page.getByRole("link", { name: "Back to technology", exact: true }).click();
  await expect(results).toHaveCount(0);
  await expect(dashboardSearch).toHaveValue("");
  await expect(overview).toBeVisible();
});

test("web subcategory cards open distinct results and use shareable URLs", async ({ page }) => {
  await page.goto("/");
  const web = page.getByRole("region", { name: "Web Applications" });
  await web.getByRole("link", { name: /^Browsers/ }).click();
  await expect(page).toHaveURL(/\/results\?domain=web&subcategory=browsers/);
  await expect(page.getByRole("heading", { name: "Browsers", exact: true })).toBeVisible();
  const records = page.locator(".index-table .cve-id");
  await expect(records).toHaveText(["CVE-2026-40001"]);
  const categories = page.getByRole("group", { name: "Web Applications subcategories" });
  await categories.getByRole("button", { name: /^Web servers/ }).click();
  await expect(records).toHaveText(["CVE-2026-40002"]);
  await categories.getByRole("button", { name: /^Site platforms/ }).click();
  await expect(page).toHaveURL(/subcategory=site-platforms/);
  await page.reload();
  await expect(categories.getByRole("button", { name: /^Site platforms/ })).toHaveAttribute("aria-pressed", "true");
  await expect(records.filter({ hasText: "CVE-2026-40000" })).toBeVisible();
  await expect(records.filter({ hasText: /CVE-2026-4000[12]/ })).toHaveCount(0);
  await expect(page.locator(".index-table .table-product").first()).toHaveText("Example / WordPress");
  await categories.getByRole("button", { name: "All in domain" }).click();
  await expect(page).not.toHaveURL(/subcategory/);
  await expect(records.filter({ hasText: "CVE-2026-40002" })).toBeVisible();
});

test("technology selector opens filtered subpages for web, database, mobile and hardware CVEs", async ({ page }) => {
  await page.goto("/");
  const technologies = page.getByRole("group", { name: "Technology domains" });
  const overview = page.getByRole("region", { name: "Browse by technology" });
  const snapshot = page.getByRole("region", { name: "NVD collection snapshot" });
  await expect(overview).toBeVisible();
  const searchButton = page.getByRole("button", { name: "Search records" });
  await expect(searchButton).toBeVisible();
  const technologyBounds = await overview.boundingBox();
  const searchBounds = await searchButton.boundingBox();
  const snapshotBounds = await snapshot.boundingBox();
  expect(technologyBounds!.y + technologyBounds!.height).toBeLessThan(searchBounds!.y);
  expect(searchBounds!.y + searchBounds!.height).toBeLessThan(snapshotBounds!.y);

  const examples = [
    { domain: "Web Applications", key: "web", subcategory: "Web servers", id: "web-servers", product: "Nginx" },
    { domain: "Databases", key: "databases", subcategory: "PostgreSQL", id: "postgresql", product: "PostgreSQL" },
    { domain: "Mobile", key: "mobile", subcategory: "Android", id: "android", product: "Android" },
    { domain: "Hardware", key: "hardware", subcategory: "Processors", id: "processors", product: "Intel Xeon" },
  ];
  for (const item of examples) {
    const selector = technologies.getByRole("button", { name: item.domain, exact: true });
    await selector.click();
    await page.getByRole("region", { name: item.domain, exact: true }).getByRole("link", { name: new RegExp(`^${item.subcategory}`) }).click();
    await expect(page).toHaveURL(`${origin}/results?domain=${item.key}&subcategory=${item.id}`);
    await expect(overview).toHaveCount(0);
    await expect(snapshot).toHaveCount(0);
    await expect(page.getByRole("heading", { name: item.subcategory, exact: true })).toBeVisible();
    await expect(page.locator(".index-table .table-product").first()).toHaveText(`Example / ${item.product}`);
    await page.getByRole("link", { name: "Back to technology" }).click();
    await expect(selector).toHaveAttribute("aria-pressed", "true");
  }
});

test("results retain non-web subcategories and unclassified evidence filters", async ({ page }) => {
  await page.goto("/");
  const technologies = page.getByRole("group", { name: "Technology domains" });
  await technologies.getByRole("button", { name: "Networking", exact: true }).click();
  await page.getByRole("region", { name: "Networking", exact: true }).getByRole("link", { name: /^VPNs/ }).click();
  await expect(page).toHaveURL(/domain=networking&subcategory=vpn/);
  const records = page.locator(".index-table .cve-id");
  await expect(records).toHaveText(["CVE-2026-40011"]);
  await page.getByRole("group", { name: "Networking subcategories" }).getByRole("button", { name: /^Firewalls/ }).click();
  await expect(records).toHaveText(["CVE-2026-40021"]);
  await page.getByRole("complementary", { name: "Technology filters" }).getByRole("button", { name: /^Databases/ }).click();
  await expect(page).toHaveURL(/domain=databases$/);
  await page.getByRole("group", { name: "Databases subcategories" }).getByRole("button", { name: /^PostgreSQL/ }).click();
  await expect(page).toHaveURL(/domain=databases&subcategory=postgresql/);
  await expect(page.locator(".index-table .table-product").first()).toHaveText("Example / PostgreSQL");
  await page.getByRole("complementary", { name: "Technology filters" }).getByRole("button", { name: /^Unclassified/ }).click();
  await page.getByRole("group", { name: "Unclassified subcategories" }).getByRole("button", { name: /^Product not specified/ }).click();
  await expect(records).toHaveText(["CVE-2026-40009"]);
});

test("legacy CVE links open the results page, filters recover, and tools follow history", async ({ page, request }) => {
  const legacySearch = await request.get("/search?domain=networking&subcategory=vpn", { maxRedirects: 0 });
  expect(legacySearch.status()).toBe(307);
  expect(legacySearch.headers().location).toBe("/results?domain=networking&subcategory=vpn");
  const legacyAssistant = await request.get("/assistant?cve=CVE-2026-40004", { maxRedirects: 0 });
  expect(legacyAssistant.status()).toBe(307);
  expect(legacyAssistant.headers().location).toBe("/?chat=1&chatCves=CVE-2026-40004");
  await page.goto("/search?days=invalid&domain=invalid&severity=invalid&page=1.5");
  await expect(page.locator(".index-table tbody tr").first()).toBeVisible();
  await expect(page).toHaveURL(/\/results$/);
  await page.goto("/?view=records&days=365&page=999"); await expect(page.locator(".index-pagination")).toContainText("Page 4 of 4"); await expect(page).toHaveURL(/\/results\?days=365&page=4/);
  await page.goto("/"); await expect(page.getByRole("heading", { level: 1, name: /Search vulnerabilities/ })).toBeVisible();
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
  await expect(detail).toHaveAttribute("aria-modal", "true");
  const cve = await detail.getByRole("heading", { level: 2 }).textContent();
  await detail.getByRole("link", { name: "Ask Zen about this CVE" }).click();
  const chatbot = page.getByRole("dialog", { name: "Zen" });
  await expect(chatbot.getByRole("link", { name: cve!, exact: true })).toBeVisible();
  await chatbot.getByRole("button", { name: "Close Zen" }).click();
  await expect(detail.getByRole("heading", { level: 2 })).toHaveText(cve!);
  await page.keyboard.press("Escape"); await expect(detail).toHaveCount(0);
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
  await page.goto("/assistant"); await expect(page).toHaveURL(/\/\?chat=1$/);
  await expect(page.getByRole("heading", { name: "What would you like to investigate?" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("dashboard has a home logo, automatically refreshes, and orders the feed newest first", async ({ page, context }) => {
  await page.clock.install();
  await page.goto("/"); await expect(page.getByRole("heading", { level: 1, name: /Search vulnerabilities/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "CVE results", exact: true })).toHaveCount(0);
  const data = await (await context.request.get("/api/research/dashboard?days=30")).json();
  await expect(page.locator(".briefing-records article")).toHaveCount(12); expect(data.summary.published).toBeGreaterThan(12);
  expect(await page.locator(".briefing-records .cve-id").allTextContents()).toEqual(data.latest.map((record: { id: string }) => record.id));
  const times = data.latest.map((record: { lastModified: string }) => Date.parse(record.lastModified)); expect(times).toEqual([...times].sort((a, b) => b - a));
  await expect(page.getByRole("group", { name: "Publication period" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Open domain library/ })).toHaveCount(0); await expect(page.locator(".research-hero, .summary-grid")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Technology domains" }).getByRole("button")).toHaveCount(10); await expect(page.getByRole("region", { name: "Quick actions" })).toBeVisible(); await expect(page.getByRole("link", { name: /Check my products/ })).toBeVisible(); await page.locator(".risk-rubric summary").click(); await expect(page.locator(".risk-rubric dl")).toBeVisible(); await expect(page.locator(".risk-rubric")).toContainText("9.0");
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
  await page.getByRole("button", { name: "Databases", exact: true }).click(); await page.getByRole("region", { name: "Databases", exact: true }).getByRole("link", { name: "View results" }).click(); await expect(page).toHaveURL(/domain=databases/); await expect(page.locator(".index-results-heading h2")).toHaveText("Databases");
  await page.getByRole("button", { name: "7 days", exact: true }).click(); await expect(page).toHaveURL(/days=7/);
  await page.getByRole("link", { name: "VulnoScope home", exact: true }).click();
  const profile = page.getByRole("region", { name: "Severity profile" });
  const high = profile.getByRole("button", { name: /^High,/ });
  await high.focus();
  await page.keyboard.press("Enter");
  await expect(high).toHaveAttribute("aria-pressed", "true");
  await profile.getByRole("link", { name: "Browse High CVEs" }).click();
  await expect(page.getByLabel("Severity filter")).toHaveValue("High");
  await page.getByRole("link", { name: "VulnoScope home", exact: true }).click();
  const prioritized = page.getByRole("link", { name: /^Critical & high/ });
  await prioritized.click();
  await expect(page.getByLabel("Severity filter")).toHaveValue("critical-high");
  await expect(page.locator(".active-filters")).toContainText("Critical & High");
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
  await page.locator(".index-table tbody tr input[type=checkbox]").nth(0).check(); await page.locator(".index-table tbody tr input[type=checkbox]").nth(1).check(); await page.getByRole("link", { name: "Compare with Zen", exact: true }).click();
  await expect(page.locator(".attached-cve")).toHaveCount(2); await expect(page.getByLabel("Your research question", { exact: true })).toContainText("Compare these vulnerabilities");
  await page.getByRole("button", { name: "Send research question", exact: true }).click(); await expect(page.locator(".message-assistant")).toContainText("mocked test answer"); expect(sent.contextIds).toHaveLength(2);
  await expect(page.locator(".chat-citations a")).toHaveCount(2); await page.getByRole("button", { name: "New conversation", exact: true }).click(); await expect(page.locator(".attached-cve")).toHaveCount(0); await page.locator(".conversation-history summary").click(); await expect(page.locator(".thread-list button")).toHaveCount(1); await expect(page.locator(".thread-list button").first()).toBeVisible(); await page.locator(".thread-list button").first().click(); await expect(page.locator(".message-assistant")).toContainText("mocked test answer"); await expect(page.locator(".attached-cve")).toHaveCount(2);
});

test("domain, severity, search, OWASP mapping, and missing-data controls work together", async ({ page }) => {
  await page.goto("/search?days=365"); await page.getByRole("searchbox").fill("PostgreSQL"); await page.getByRole("button", { name: "Search records", exact: true }).click();
  await expect(page).toHaveURL(/q=PostgreSQL/); await expect(page.locator(".index-table tbody tr")).toHaveCount(7);
  await page.getByLabel("Severity filter", { exact: true }).selectOption("Low"); await expect(page.locator(".index-table tbody tr")).toHaveCount(7);
  await page.getByRole("button", { name: "Clear filters", exact: true }).click(); await page.getByLabel("OWASP mapping filter").selectOption("a01"); await expect(page).toHaveURL(/owasp=a01/); await expect(page).not.toHaveURL(/q=PostgreSQL/);
  await page.locator(".index-table .cve-id").first().click(); await expect(page.locator(".owasp-context")).toContainText("Broken Access Control");
  await page.goto("/search?days=365&cve=CVE-2026-40004"); await expect(page).toHaveURL(/\/results\?days=365&cve=CVE-2026-40004/); await expect(page.getByRole("heading", { name: "CVSS assessment", exact: true })).toBeAttached(); await expect(page.locator(".detail-content")).toContainText("CVSS vector unavailable"); await expect(page.locator(".detail-content")).toContainText("Remediation guidance unavailable");
});

test("responsive studio navigation, dark and bright themes, and provider configuration states", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto("/"); await expect(page.locator(".briefing-records article")).toHaveCount(12); await expect(page.locator(".technology-browser")).toBeVisible();
  await page.screenshot({ path: "test-results/research-dashboard-desktop.png", fullPage: true });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light"); await page.getByRole("button", { name: "Switch to dark theme", exact: true }).click(); await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-theme", "dark"); await page.getByRole("button", { name: "Switch to light theme", exact: true }).click(); await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-theme", "light"); await page.getByRole("button", { name: "Switch to dark theme", exact: true }).click();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/", "/results?days=365", "/assistant"]) { await page.goto(path); await expect(page.getByRole("heading", { name: path.startsWith("/results") ? "CVE results" : "Search vulnerabilities" })).toBeVisible(); if (path === "/") await expect(page.locator(".briefing-records article")).toHaveCount(12); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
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
