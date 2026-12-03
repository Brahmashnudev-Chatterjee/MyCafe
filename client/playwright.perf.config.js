import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./performance",
  testMatch: "**/*.spec.js",
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173" },
  projects: [
    { name: "production-desktop-1920", use: { browserName: "chromium", viewport: { width: 1920, height: 1080 } } },
    { name: "production-mobile-390", use: { browserName: "chromium", viewport: { width: 390, height: 844 } } }
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173/about",
    reuseExistingServer: false,
    timeout: 120_000
  }
});
