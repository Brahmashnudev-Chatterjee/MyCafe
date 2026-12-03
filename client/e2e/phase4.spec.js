import { test, expect } from "@playwright/test";

test("Phase 4 billing and review pages require authentication", async ({ page }) => {
  await page.goto("/user/bills");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/user/reviews");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/admin/billing");
  await expect(page).toHaveURL(/\/login$/);
});
