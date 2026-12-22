import { createClient } from "$lib/prismicio";
// Import the canonical origin from its single source of truth — never re-hardcode
// it here. Duplicating the origin is how sibling sites grew a stale-`www` drift
// bug: the sitemap kept emitting the old host after the canonical constant moved.
import { SITE_URL } from "$lib/site";

// Prerendered alongside the rest of the site, so it's a static file Netlify serves.
export const prerender = true;

// The `page` documents that have a route: the home doc at `/` and one named
// route folder per uid under `src/routes/[[preview=preview]]/`. A `page` doc
// with any other uid has no page to show (the `[uid]` catch-all answers 404),
// so it is not listed. Add the uid here when you add its route folder.
/** @type {Record<string, string>} */
const PAGE_PATHS = {
  home: "/",
  about: "/about",
  contact: "/contact",
  login: "/login",
  "property-management": "/property-management",
  "development-and-investments": "/development-and-investments",
};

export async function GET({ fetch }) {
  const client = createClient({ fetch });
  const docs = await client.dangerouslyGetAll().catch(() => []);

  const seen = new Set();
  const urls = [];
  for (const doc of docs) {
    const path = doc.type === "page" && doc.uid ? PAGE_PATHS[doc.uid] : undefined;
    if (!path) continue;
    const loc = SITE_URL + path;
    if (seen.has(loc)) continue;
    seen.add(loc);
    const lastmod = doc.last_publication_date?.slice(0, 10);
    urls.push(
      `\t<url>\n\t\t<loc>${loc}</loc>${lastmod ? `\n\t\t<lastmod>${lastmod}</lastmod>` : ""}\n\t</url>`,
    );
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>`;

  return new Response(body, {
    headers: { "Content-Type": "application/xml" },
  });
}
