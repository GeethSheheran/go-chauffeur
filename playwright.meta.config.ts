import config from "./playwright.config";

// Run after `npm run build`. The hostname proxy in these tests needs production
// assets, without development HMR's origin-dependent hydration behavior.
const metaConfig = {
  ...config,
  testMatch: "meta-whatsapp.e2e.ts",
  use: { ...config.use, baseURL: "http://127.0.0.1:3101" },
  webServer: {
    command: "npx next start --hostname 127.0.0.1 --port 3101",
    url: "http://127.0.0.1:3101",
    reuseExistingServer: false,
  },
};

export default metaConfig;
