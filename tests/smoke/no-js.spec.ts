import { test, expect } from "@playwright/test";

// The root layout server-renders a full-screen splash scrim that only script
// removes. With scripting off it must not cover the page. One route is enough:
// the scrim and the rule that hides it both come from the layout and app.html,
// which every page shares.
test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the splash scrim does not cover the page", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const scrim = page.locator(".splash-scrim");
    // The scrim is in the served markup; the noscript rule is what hides it.
    await expect(scrim).toHaveCount(1);
    await expect(scrim).toBeHidden();
  });
});
