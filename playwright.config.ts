import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:43101";
const viewport = { width: 390, height: 844 };

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL,
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "chromium-390",
      use: { ...devices["Pixel 7"], viewport, screen: viewport },
    },
    {
      name: "webkit-390",
      use: { ...devices["iPhone 13"], viewport, screen: viewport },
    },
  ],
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 43101",
    url: baseURL,
  },
});
