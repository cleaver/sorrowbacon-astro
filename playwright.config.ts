import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4322",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "npx wrangler dev --ip 127.0.0.1 --port 4322",
    url: "http://127.0.0.1:4322/contact",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
