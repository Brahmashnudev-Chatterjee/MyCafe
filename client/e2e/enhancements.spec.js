import { test, expect } from "@playwright/test";

test("customer portal exposes the live-order widget and accessible notification centre", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Enhancement Guest");
  await page.getByLabel("Phone Number").fill(`98654${String(Date.now()).slice(-5)}`);
  await page.getByLabel("Email").fill(`enhancement-${crypto.randomUUID()}@cafe.test`);
  await page.getByLabel("Password", { exact: true }).fill("StrongPass123");
  await page.getByRole("textbox", { name: "Confirm Password", exact: true }).fill("StrongPass123");
  await page.getByRole("button", { name: "Register" }).click();

  await expect(page.getByRole("heading", { name: /Welcome back/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Active order" })).toBeVisible();
  await expect(page.locator(".table-order-header-button b")).toHaveCount(0);
  await page.getByRole("button", { name: /Notifications/i }).click();
  await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
  const menuLink = page.getByRole("link", { name: "Menu & offers" });
  if (page.viewportSize().width <= 800) await page.getByRole("button", { name: "Open navigation" }).click();
  await menuLink.click();
  await expect(page.getByRole("heading", { name: "Menu & Daily Offers" })).toBeVisible();
  await page.locator(".table-order-header-button").click();
  await expect(page.getByRole("heading", { name: "Review & place your order" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your table order is empty" })).toBeVisible();
});
