import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL },
  webServer: {
    command: `pnpm ${process.env.CI ? "start" : "dev"} --hostname localhost --port 3000`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
