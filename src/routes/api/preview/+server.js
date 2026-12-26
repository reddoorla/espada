import { redirectToPreviewURL } from "@prismicio/svelte/kit";
import { createClient } from "$lib/prismicio.js";

export async function GET({ fetch, request, cookies }) {
  const client = createClient({ fetch });
  const response = await redirectToPreviewURL({ client, request, cookies });

  // A share link from Prismic's toolbar names its page in `?path=`, and that is
  // passed on as it came. Every page outside /preview is prerendered, so
  // `?path=/about` would show the published page, not the draft (#117).
  const location = response.headers.get("Location") ?? "/";
  if (!/^\/preview(?:[/?#]|$)/.test(location)) {
    response.headers.set("Location", `/preview${location}`);
  }

  return response;
}
