import { test, expect } from "@playwright/test";

// The root layout server-renders a full-screen splash scrim. Script normally
// fades it out and removes it; when script never arrives, app.css has to clear
// it. `no-js.spec.ts` holds the third case, scripting switched off.
for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(`motion: ${reducedMotion}`, () => {
    test.use({ contextOptions: { reducedMotion } });

    test("the scrim clears when no script file loads", async ({ page }) => {
      let blocked = 0;
      await page.route("**/*", (route) => {
        if (route.request().resourceType() !== "script") return route.continue();
        blocked += 1;
        return route.abort();
      });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const scrim = page.locator(".splash-scrim");
      await expect(scrim).toBeHidden({ timeout: 10_000 });
      // Still in the page: CSS cleared it, not script.
      await expect(scrim).toHaveCount(1);
      expect(blocked).toBeGreaterThan(0);
    });
  });
}
