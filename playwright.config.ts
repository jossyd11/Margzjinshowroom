import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { rmSync } from "node:fs";

const DATA = path.resolve(__dirname, ".data-e2e");
rmSync(DATA, { recursive: true, force: true }); rmSync(DATA + "-fb", { recursive: true, force: true }); // every run starts from the seeded catalog

const PORT = 3300;
export default defineConfig({
  testDir: "tests/e2e", timeout: 60_000, fullyParallel: false, workers: 1, retries: 0, reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, ...devices["Pixel 5"], trace: "off" },
  webServer: [
    {
      command: "npm run start -w apps/web -- -p " + PORT, url: `http://localhost:${PORT}/api/health`, reuseExistingServer: false, timeout: 60_000,
      env: { DATA_DIR: DATA, NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`, NEXT_PUBLIC_ANALYTICS_DEBUG: "1", SESSION_SECRET: "e2e-secret-0123456789abcdef", PAYMENT_PROVIDER: "mock", CRON_SHARED_SECRET: "e2e-cron-secret-123", ADMIN_BOOTSTRAP_EMAIL: "admin@margzjin.test" },
    },
    {
      // Firebase-mode server, used only to check how the login page renders (no Firebase credentials are used).
      command: "npm run start -w apps/web -- -p 3301", url: "http://localhost:3301/api/health", reuseExistingServer: false, timeout: 60_000,
      env: { DATA_DIR: DATA + "-fb", NEXT_PUBLIC_SITE_URL: "http://localhost:3301", SESSION_SECRET: "e2e-secret-0123456789abcdef", AUTH_MODE: "firebase", PAYMENT_PROVIDER: "mock" },
    },
  ],
});
