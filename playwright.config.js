import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

// By default the tests start the app locally with `npm run dev`.
// To test the live site instead, set E2E_BASE_URL, e.g.
//   E2E_BASE_URL=https://csd-repo-ai-three.vercel.app npm run test:e2e
const baseURL = process.env.E2E_BASE_URL || "http://localhost:5173";
const testingLocalApp = !process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: testingLocalApp
    ? {
        command: "npm run dev -- --port 5173 --strictPort",
        url: "http://localhost:5173",
        reuseExistingServer: true,
        timeout: 120_000,
      }
    : undefined,
});
