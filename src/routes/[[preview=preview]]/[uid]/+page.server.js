import { error } from "@sveltejs/kit";

// Every page on this site is a named route folder beside this one. This
// catch-all has an empty +page.svelte, so a `page` document with no folder of
// its own (today only "home", which is served at "/") must answer 404 here and
// not ship as a blank page.
export function load() {
  error(404, "Page not found");
}
