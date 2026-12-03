import { test, expect } from "@playwright/test";

test("Phase 3 protected menu and kitchen routes are route-safe", async ({ page }) => {
  await page.goto("/user/menu");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/admin/kitchen");
  await expect(page).toHaveURL(/\/login$/);
});
