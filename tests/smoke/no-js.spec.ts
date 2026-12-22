import { test, expect } from "@playwright/test";
import { smokeRoutes } from "./routes";

// The layout server-renders a full-screen splash scrim that only script
// removes. Without script it must not cover the page.
test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const route of smokeRoutes.filter((r) => (r.expectStatus ?? 200) === 200)) {
    test(`${route.path} is not covered by the splash scrim`, async ({ page }) => {
      await page.goto(route.path, { waitUntil: "domcontentloaded" });
      const scrim = page.locator(".splash-scrim");
      // The scrim is in the served markup; the noscript rule is what hides it.
      await expect(scrim).toHaveCount(1);
      await expect(scrim).toBeHidden();
    });
  }
});
