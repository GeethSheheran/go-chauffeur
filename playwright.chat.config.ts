import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testMatch: "floating-chat.spec.ts",
  use: { ...base.use, baseURL: "http://127.0.0.1:3001" },
  webServer: {
    command: "npx next dev --hostname 127.0.0.1 --port 3001",
    url: "http://127.0.0.1:3001",
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      GOCHAT_E2E: "1",
    },
  },
});
