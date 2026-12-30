import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 45000,
  webServer: [
    {
      command: "pnpm dev --port 5188 --strictPort",
      env: { VITE_CORTEX_ORIGIN: "" },
      url: "http://127.0.0.1:5188",
      reuseExistingServer: false,
    },
    {
      command: "pnpm preview --host 127.0.0.1 --port 4179 --strictPort",
      url: "http://127.0.0.1:4179",
      reuseExistingServer: false,
    },
  ],
  use: {
    baseURL: "http://127.0.0.1:4179",
    viewport: { width: 390, height: 844 },
    locale: "en-GB",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
      args: ["--enable-unsafe-swiftshader"],
    },
  },
});
