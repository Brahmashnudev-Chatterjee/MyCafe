import { expect, test } from "@playwright/test";

test("records production navigation and Web Vitals", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    window.__cafeVitals = { lcp: 0, cls: 0 };
    try {
      new PerformanceObserver((entries) => {
        const latest = entries.getEntries().at(-1);
        if (latest) window.__cafeVitals.lcp = latest.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((entries) => {
        for (const entry of entries.getEntries()) {
          if (!entry.hadRecentInput) window.__cafeVitals.cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {
      window.__cafeVitals.observersUnsupported = true;
    }
  });

  const response = await page.goto("/about", { waitUntil: "load" });
  expect(response?.ok()).toBe(true);
  await page.waitForTimeout(1500);

  const metrics = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0];
    const firstContentfulPaint = performance.getEntriesByName("first-contentful-paint")[0]?.startTime || 0;
    const transferredBytes = performance.getEntriesByType("resource")
      .reduce((total, entry) => total + (entry.transferSize || 0), navigation.transferSize || 0);
    return {
      fcpMs: firstContentfulPaint,
      lcpMs: window.__cafeVitals.lcp,
      cls: window.__cafeVitals.cls,
      domContentLoadedMs: navigation.domContentLoadedEventEnd,
      loadMs: navigation.loadEventEnd,
      transferredBytes
    };
  });

  expect(metrics.fcpMs).toBeGreaterThan(0);
  expect(metrics.lcpMs).toBeGreaterThan(0);
  expect(Number.isFinite(metrics.cls)).toBe(true);
  expect(metrics.domContentLoadedMs).toBeGreaterThan(0);
  expect(metrics.loadMs).toBeGreaterThan(0);
  console.log(`PRODUCTION_METRICS ${testInfo.project.name} ${JSON.stringify(metrics)}`);
});
