import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

test("public portal meets axe WCAG 2.1 AA checks", async ({ page }, testInfo) => {
  test.skip(!["chromium-desktop-1920", "chromium-mobile-390"].includes(testInfo.project.name), "Accessibility audit runs on Chromium desktop and mobile only.");

  for (const route of ["/", "/about", "/menu", "/services", "/enquiry", "/login", "/register", "/not-a-page"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, `${route}: ${results.violations.map((violation) => violation.id).join(", ")}`).toEqual([]);
  }
});
