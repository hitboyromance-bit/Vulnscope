import { defineConfig, devices } from "@playwright/test";
const origin = "http://127.0.0.1:3100";
const databasePath = process.env.E2E_DATABASE_PATH || `.data/e2e-${process.pid}.sqlite`;
process.env.E2E_DATABASE_PATH = databasePath;
process.env.DATABASE_PATH = databasePath;
process.env.DATABASE_URL = "";
export default defineConfig({
  testDir: "./tests/e2e", fullyParallel: false, workers: 1, timeout: 90000, expect: { timeout: 15000 },
  use: { baseURL: origin, trace: "retain-on-failure", ...devices["Desktop Chrome"], ...(process.platform === "win32" ? { channel: "msedge" } : {}) },
  webServer: { command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3100", url: `${origin}/api/health`, reuseExistingServer: false, timeout: 120000, stdout: "pipe",
    env: { NEXT_DIST_DIR: ".next-test", DATABASE_PATH: databasePath, DATABASE_URL: "", NEXT_PUBLIC_SITE_URL: origin, REGISTRATION_ENABLED: "true", GEMINI_API_KEY: "", ANTHROPIC_API_KEY: "", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
