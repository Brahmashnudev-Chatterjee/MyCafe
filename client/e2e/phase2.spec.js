import { test, expect } from "@playwright/test";

test("public pages load and navigation is accessible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Welcome to Café Rasa" })).toBeVisible();
  await expect(page.locator(".hero-tagline")).toHaveText("Every Flavour, an Emotion");

  const menu = page.getByRole("button", { name: "Menu", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: "About", exact: true }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("heading", { name: "About Café Rasa" })).toBeVisible();

  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: "Enquiry", exact: true }).click();
  await expect(page).toHaveURL(/\/enquiry$/);
  await expect(page.getByRole("heading", { name: "Contact Café Rasa" })).toBeVisible();
});
