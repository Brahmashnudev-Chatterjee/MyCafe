import { test, expect } from "@playwright/test";

test("Phase 5 admin screens require an authenticated admin", async ({ page }) => {
  for (const route of ["/admin/analytics", "/admin/users", "/admin/expenses", "/admin/blogs", "/admin/enquiries"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
  }
});
