import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "VulnoScope - a clearer view of vulnerability research";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const artwork = `data:image/png;base64,${(await readFile(join(process.cwd(), "public/images/signal-lens.png"))).toString("base64")}`;
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "48px 58px", backgroundColor: "#f6f6f2", color: "#222433", fontFamily: "Arial, sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 25, borderBottom: "1px solid #d9dbe5" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 32, fontWeight: 700, letterSpacing: -1 }}><svg width="44" height="44" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#384bc8" /><path d="M9 13V9h4m6 0h4v4m0 6v4h-4m-6 0H9v-4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><circle cx="16" cy="16" r="3" fill="#fff" /></svg>vulnoscope</div>
        <span style={{ fontSize: 11, letterSpacing: 2, color: "#606374" }}>VISUAL RESEARCH STUDIO</span>
      </div>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 36 }}>
        <div style={{ display: "flex", flexDirection: "column", width: 570 }}>
          <span style={{ fontSize: 12, letterSpacing: 2, color: "#384bc8", marginBottom: 23 }}>PUBLIC INTELLIGENCE. CLEAR CONTEXT.</span>
          <span style={{ fontSize: 48, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>Research starts</span>
          <span style={{ fontSize: 48, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2, color: "#384bc8", marginTop: 8 }}>with a clearer view.</span>
          <span style={{ fontSize: 19, color: "#606374", lineHeight: 1.6, marginTop: 23 }}>Explore computing domains, investigate public CVEs, and keep the evidence in view.</span>
        </div>
        <img src={artwork} alt="" width={430} height={280} style={{ objectFit: "cover", objectPosition: "70% center", borderRadius: 16, border: "1px solid #d9dbe5" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 21, borderTop: "1px solid #d9dbe5", color: "#606374", fontSize: 12 }}><span>NVD / CVE / MITRE CWE / OWASP</span><span>Evidence-led. Source-linked.</span></div>
    </div>,
    size,
  );
}
