import { asText } from "@prismicio/client";
import * as env from "$app/env/private";
import { createIngestAction } from "@reddoorla/maintenance/forms";
import { contactActionOptions } from "$lib/server/contact-action";
import { replyCopyFor } from "$lib/server/reply-copy";

import { createClient } from "$lib/prismicio";

import type { Actions, PageServerLoad } from "./$types";

// The root layout sets `prerender = "auto"`; a form `action` cannot run on a
// prerendered route ("Cannot prerender pages with actions"). Opt out — this
// route is genuinely dynamic.
export const prerender = false;

export const load: PageServerLoad = async ({ fetch, cookies }) => {
  const client = createClient({ fetch, cookies });

  // The page body below is hardcoded, but the <head> meta (title/description)
  // is driven by the "contact" Prismic doc via the root layout. This used to
  // fetch the "home" doc, which gave / and /contact identical <title>s.
  const page = await client.getByUID("page", "contact");

  return {
    page,
    title: asText(page.data.title),
    meta_description: page.data.meta_description,
    meta_title: page.data.meta_title,
    meta_image: page.data.meta_image.url,
    // Plant a per-request timestamp for the bot timing screen.
    formTs: Date.now(),
  };
};

export const actions: Actions = {
  default: createIngestAction(
    contactActionOptions({
      getConfig: () => ({
        url: env.FORMS_INGEST_URL,
        token: env.FORMS_INGEST_TOKEN,
      }),
      replyCopy: (event) => replyCopyFor(event, "contact"),
    }),
  ),
};
