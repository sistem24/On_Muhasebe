import { defineConfig, devices } from "@playwright/test";

/**
 * Uçtan uca testler.
 * - CI: üretim derlemesi `next start` ile 3100 portunda başlatılır (bkz. .github/workflows/ci.yml).
 * - Yerel: çalışan bir sunucuya karşı `E2E_BASE_URL=http://localhost:3001 npm run test:e2e`;
 *   tarayıcı indirmeden kurulu Edge/Chrome için `PW_CHANNEL=msedge`.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run start -- -p 3100",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
