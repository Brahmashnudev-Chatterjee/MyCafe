import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  // Keep the Vite and API development servers responsive while the same
  // suite runs four viewport variants in each browser engine.  Parallel
  // Firefox/WebKit navigations otherwise intermittently exhaust a local
  // Windows machine and turn harmless route-guard checks into timeouts.
  workers: process.env.CI ? 2 : 2,
  use: { baseURL: "http://localhost:5173", trace: "retain-on-failure" },
  projects: ["chromium", "firefox", "webkit"].flatMap((browserName) =>
    [
      { name: "desktop-1920", viewport: { width: 1920, height: 1080 } },
      { name: "laptop-1366", viewport: { width: 1366, height: 768 } },
      { name: "tablet-768", viewport: { width: 768, height: 1024 } },
      { name: "mobile-390", viewport: { width: 390, height: 844 } }
    ].map(({ name, viewport }) => ({
      name: `${browserName}-${name}`,
      use: { browserName, viewport }
    }))
  ),
  webServer: [
    { command: "npm run dev --prefix ../server", url: "http://localhost:5000/api/v1/health", reuseExistingServer: true },
    { command: "npm run dev --prefix .", url: "http://localhost:5173", reuseExistingServer: true }
  ]
});
