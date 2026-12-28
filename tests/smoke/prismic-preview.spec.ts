import { test, expect, type APIRequestContext } from "@playwright/test";
import config from "../../prismic.config.json" with { type: "json" };

// A Prismic preview from the link an editor opens to the page it ends on
// (#117). The token is the repository's own published ref: Prismic resolves the
// document, the cookie is set and the page is rendered on request under /preview,
// as for an editor. An editor's own draft and the toolbar itself are not covered.
const api = `https://${config.repositoryName}.cdn.prismic.io/api/v2`;

async function aboutPage(request: APIRequestContext) {
  const { refs } = (await (await request.get(api)).json()) as {
    refs: { ref: string; isMasterRef?: boolean }[];
  };
  const token = refs.find((r) => r.isMasterRef)!.ref;
  const found = await request.get(`${api}/documents/search`, {
    params: { ref: token, q: '[[at(my.page.uid,"about")]]' },
  });
  const { results } = (await found.json()) as { results: { id: string }[] };
  return { token, documentId: results[0].id };
}

test("a preview link opens the draft page, and ending the preview leaves it in place", async ({
  page,
  request,
}) => {
  // The live toolbar knows this token is no editor's session and clears the
  // cookie as soon as it loads, so it is kept out: the events it sends are sent
  // by hand below.
  await page.route("https://static.cdn.prismic.io/**", (route) => route.abort());
  const { token, documentId } = await aboutPage(request);
  await page.goto(`/api/preview?${new URLSearchParams({ token, documentId })}`, {
    waitUntil: "load",
  });
  await expect(page).toHaveURL((url) => url.pathname === "/preview/about");
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "io.prismic.preview")).toBeDefined();
  // The toolbar mounts for a previewer, and asks for the version upstream does.
  await expect(page.locator('script[src*="static.cdn.prismic.io/prismic.js"]')).toHaveAttribute(
    "src",
    /[?&]repo=espada&v=5$/,
  );

  await page.evaluate(() => window.scrollTo(0, 400));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  // The listener attaches on mount; retry the event until the navigation happens.
  await expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(new Event("prismicPreviewEnd", { cancelable: true })),
    );
    await expect(page).toHaveURL((url) => url.pathname === "/about", { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test.describe("a share link's ?path=", () => {
  for (const [path, location] of [
    ["/about", "/preview/about"],
    ["/preview/about", "/preview/about"],
    ["/preview", "/preview"],
    ["/previews-of-nothing", "/preview/previews-of-nothing"],
    ["/about?a=1#team", "/preview/about?a=1#team"],
    ["/", "/preview/"],
    // Not a path on this site: ignored, and the home page's draft opens.
    ["//evil.example", "/preview/"],
    ["https://evil.example/", "/preview/"],
  ]) {
    test(`${path} goes to ${location}`, async ({ request }) => {
      const response = await request.get(`/api/preview?${new URLSearchParams({ path })}`, {
        maxRedirects: 0,
      });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toBe(location);
    });
  }
});
