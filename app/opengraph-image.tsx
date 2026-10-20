import { ImageResponse } from "next/og";

export const alt = "VulnScope — clear, evidence-led vulnerability intelligence";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#06152b",
          backgroundImage: "radial-gradient(circle at 82% 18%, #173b6b 0, #06152b 42%)",
          color: "#e4edf9",
          padding: "72px 78px",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18, color: "#9cc8ff", fontSize: 22, letterSpacing: 5 }}>
          <div style={{ display: "flex", width: 52, height: 52, alignItems: "center", justifyContent: "center", borderRadius: 12, background: "#398bff", color: "#06152b", fontSize: 32, fontWeight: 800 }}>V</div>
          VULNSCOPE / SECURITY BRIEF
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ color: "#80baff", fontSize: 19, letterSpacing: 5 }}>PUBLIC VULNERABILITY INTELLIGENCE</div>
          <div style={{ maxWidth: 970, fontSize: 68, fontWeight: 700, lineHeight: 1.12 }}>See the risk. Verify the evidence.</div>
          <div style={{ color: "#b5c7de", fontSize: 27 }}>CVE details · severity · affected products · remediation context</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #315174", paddingTop: 22, color: "#91a8c4", fontSize: 18 }}>
          <span>Built from public NVD records</span>
          <span>VULNSCOPE</span>
        </div>
      </div>
    ),
    { ...size },
  );
}