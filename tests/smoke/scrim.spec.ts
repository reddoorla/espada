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
      // Later than script starts its own fade, even on a slow connection.
      await expect(scrim).toHaveCSS("animation-delay", "2.5s");
      await expect(scrim).toHaveCSS("opacity", "0", { timeout: 10_000 });
      // Still in the page: CSS cleared it, not script.
      await expect(scrim).toHaveCount(1);
      expect(blocked).toBeGreaterThan(0);
    });
  });
}

// A click during the intro's fade reuses the scrim element, timer included. That
// moment is too short to hit reliably here, so this holds what prevents it.
test("once the visitor navigates, the CSS timer no longer runs on the scrim", async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const sample = () => {
      const scrim = document.querySelector(".splash-scrim");
      if (scrim && location.pathname === "/login") seen.push(getComputedStyle(scrim).animationName);
      requestAnimationFrame(sample);
    };
    sample();
  });
  await page.goto("/contact", { waitUntil: "domcontentloaded" });
  // Script has started: it took the first scrim away.
  await expect(page.locator(".splash-scrim")).toHaveCount(0, { timeout: 20_000 });
  await page.getByRole("link", { name: "Investor Login" }).click();
  await page.waitForURL("**/login");
  await expect(page.locator(".splash-scrim")).toHaveCount(0, { timeout: 10_000 });
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen.length).toBeGreaterThan(0);
  expect(new Set(seen)).toEqual(new Set(["none"]));
});
