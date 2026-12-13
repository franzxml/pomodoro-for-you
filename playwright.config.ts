import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3417";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: { baseURL, browserName: "chromium", timezoneId: "Asia/Pontianak" },
  webServer: {
    command: "npm start -- --hostname 127.0.0.1 --port 3417",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
