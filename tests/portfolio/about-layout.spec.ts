import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1440, height: 900 },
]) {
  test(`About opens on request without a portrait at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.locator("#desktop")).toBeVisible();
    const app = page.locator("#about");
    await expect(app).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Desktop tips" })).toHaveCount(0);
    await page.goto("/?app=about");
    await expect(app).toBeVisible();
    const introduction = app.getByText(/^My name is /).first();
    await expect(introduction).toBeInViewport();
    await expect(app.getByRole("img", { name: "Alex Unnippillil Logo" })).toHaveCount(0);
    const sections = app.getByRole("button", { name: "About Alex sections" });
    if (await sections.isVisible()) {
      const button = await sections.boundingBox();
      const text = await introduction.boundingBox();
      expect(text!.y).toBeGreaterThanOrEqual(button!.y + button!.height);
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await mkdir("portfolio-screenshots", { recursive: true });
    await page.screenshot({ path: `portfolio-screenshots/about-layout-${viewport.width}x${viewport.height}.png`, animations: "disabled" });
  });
}
