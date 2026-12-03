import { test, expect } from "@playwright/test";

test("register redirects to dashboard and login/register history is replaced", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Browser Guest");
  await page.getByLabel("Phone Number").fill(`98765${String(Date.now()).slice(-5)}`);
  await page.getByLabel("Email").fill(`browser-${crypto.randomUUID()}@cafe.test`);
  await page.getByLabel("Password", { exact: true }).fill("StrongPass123");
  await page.getByRole("textbox", { name: "Confirm Password", exact: true }).fill("StrongPass123");
  await page.getByRole("button", { name: "Register" }).click();

  await expect(page).toHaveURL(/\/user\/dashboard$/);
  await page.goBack();
  await expect(page).not.toHaveURL(/\/register$/);
});
