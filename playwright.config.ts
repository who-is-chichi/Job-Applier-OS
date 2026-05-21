import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  use: {
    baseURL: "http://localhost:3001",
    headless: true,
  },
  webServer: {
    command: 'cmd /c "set NEXT_DIST_DIR=.next-e2e&& node_modules\\.bin\\next.cmd dev -p 3001"',
    url: "http://localhost:3001/saved-searches",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
