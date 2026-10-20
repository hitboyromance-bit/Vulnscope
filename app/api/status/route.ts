import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    providers: {
      claude: Boolean(process.env.ANTHROPIC_API_KEY),
      gemini: Boolean(process.env.GEMINI_API_KEY),
    },
    nvdApiKeyConfigured: Boolean(process.env.NVD_API_KEY),
  });
}
