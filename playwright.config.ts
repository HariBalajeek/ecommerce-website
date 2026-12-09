import { defineConfig } from "@playwright/test";

const host = "http://localhost";
const env = {
  STOREFRONT_PORT: "5373",
  ADMIN_PORT: "5374",
  API_PORT: "4400",
  NODE_ENV: "test",
  MONGODB_URI: "",
  ADMIN_ORIGIN: `${host}:5374`,
  STOREFRONT_ORIGIN: `${host}:5373`,
  VITE_API_BASE_URL: `${host}:4400/api/v1`,
  CORS_ORIGINS: `${host}:5373,${host}:5374`,
};

export default defineConfig({
  testDir: "tests",
  use: {
    baseURL: `${host}:5374`,
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run dev -w @ecommerce/admin -- --bypass-lock",
      url: `${host}:5374`,
      env,
    },
    {
      command: "npm run dev -w @ecommerce/storefront -- --bypass-lock",
      url: `${host}:5373`,
      env,
    },
    { command: "npm run dev:api", url: `${host}:4400/api/v1/health`, env },
  ],
});
