# Espada — Work Journal

Running log of build work: what was done, why, and where it landed.
Chronological — newest entry at the bottom. The [README](../README.md) says what
the stack is; this is the history of getting it there.

The convention is in [CLAUDE.md](../CLAUDE.md) under "The work journal". In
short: every working session appends a dated entry, prose over bullets, why
over what, and history is never edited to be right — a later entry corrects an
earlier one and says so.

---

## 2026-09-05 — Journal opened, and 131 commits of history summarised rather than reconstructed (`chore/work-journal`)

The journal starts today, so this first entry is a **backfill**: a deliberately
coarse summary of what came before, written from the commit log rather than
from memory. Detail below this line is trustworthy; detail above it is not, and
nothing here should be cited as though someone wrote it down at the time. The
commit log remains the record for anything before 2026-09-05.

**What this repo is.** The marketing site for Espada — "a diversified
commercial real estate firm with deep roots in San Antonio, Texas & beyond", in
the home page's own words — at `espadarealestate.com`. SvelteKit 2 / Svelte 5 /
Tailwind v4 / Prismic, deployed on Netlify. 131 commits, 2024-11-18 to
2026-09-01.

**The eras, roughly.** The first 26 commits are the original build, and they
run from `initial commit` to a live five-page site in three weeks of
November 2024 — terse lowercase messages, npm, no CI, no tests, pages written
by hand. Then 2025 goes nearly dormant: **seven commits in the entire year**,
all of them small — mobile fixes, an image swap, a `robots.txt`.

The repo's real engineering is 2026, and it is a retrofit rather than a
rewrite. May and June carry 61 commits of it: npm → pnpm, onboarding to
`@reddoorla/maintenance` and its shared configs, Svelte 4 → 5 codemods across
35 files, Vite 5 → 6, then Tailwind 3 → 4 and Prismic v1 → v2 back to back
(#5), eslint 8 → 10, `adapter-auto` → `adapter-netlify`, and **21 dead
components deleted** (#6) — they were generating roughly 60 of the 75
svelte-check warnings and burying the ones on live components. July is
hardening: a `/health` endpoint, the smoke suite, Turnstile on the contact form, a
Prismic-backed `sitemap.xml`, and three SEO defects that had shipped silently —
`og:image` rendering as `undefined`, pages with no meta description, and
`/contact` fetching the _home_ document, so two routes claimed the title
"Espada". August and September are almost entirely dependency and CI work.

**One thing worth pulling forward.** `docs/morning-reports/MORNING_REPORT_2026-06-05.md`
predicted that the contact form was capturing no leads at all: it used the
bare `netlify` attributes, but Netlify detects forms by scanning static HTML at
build time and this site is SSR with no static fallback. Eleven days later the
form moved onto the fleet's central ingest (#12). Whether submissions were in
fact being dropped for the eighteen months before that was never confirmed —
the review inferred it from the setup, and the fix removed the question rather
than answering it.

**State as of this entry.** `main` at `ead3fab`, tree clean, nothing in flight.
Twenty-one merged feature and Renovate branches are still on the remote,
undeleted; none of them is work in progress.

**What changed today.** This file, and a `CLAUDE.md`, which this repo did not
have — the retrofit gave it the fleet's tooling but never the fleet's session
notes, so the shape of this particular site has had to be rediscovered from
source each time.

## 2026-09-14 — The cockpit's "2 lead notifications bounced" is Espada's spam filter, not a dead address (reddoor-maintenance#783)

The fleet digest has carried one critical item for this site since 2026-09-11:
"Espada — 2 lead notifications bounced (14d) — check the point-of-contact
address." The address is fine. The two bounces are Espada's inbound mail
filter refusing the lead-notification emails as spam — their filter is more
selective than our submission screening, so a form entry we let through was
rejected on their side. The alarm's instruction is wrong for this case.

**Why the signal says what it says.** The whole bounce-tracking path in
reddoor-maintenance was built for this site: in July, `apm@` bounced 4 of 8
notifications with nothing alarming, so the Resend webhook now flips a
submission's `notify_status` to `bounced` and the cockpit fires at 2 bounces in
a 14-day window. It records only _that_ Resend reported a bounce, not the
receiving server's reason, so a dead mailbox and a content rejection by a spam
filter look identical once stored. The same signal that was designed to catch
July's problem fires today for a different cause, and nothing in the data can
tell the two apart.

**What clears it, and what does not.** Nothing operator-facing. Accepted Watch
Conditions only mute the yellow watch tier; the bounce alarm is an attention
item and bypasses it. `notify_status` has no acknowledged value. The alarm
ages out on its own once the bounced submissions leave the window, which for
these two is no later than 2026-09-25. The only immediate exit is a direct
write to the production `submissions` table, flipping the in-window rows from
`bounced` back to `sent` (the value they held before the webhook). That is
what happened, by row id, once the operator authorised it — the session's
sandbox had refused production database access until then, including the
read-only listing.

**What the rows said.** Espada has had four bounced notifications since the
bounce tracking went in: 2026-07-24, 2026-08-06, 2026-08-31 and 2026-09-11.
All four are the same shape — a sales pitch pasted into the contact form
(backpacks twice, virtual-assistant services, paid traffic) — and the two in
the window had already been marked spam by hand. Their spam scores were 30
and 55, under the auto-filter line, so the notification went out and Espada's
filter refused it. That is the whole mechanism: the client's filter catches
what our classifier scores as borderline. Eight Espada submissions since
2026-09-03 were auto-filtered with no notification sent, so the classifier is
catching most of this traffic; these two slipped under. The window is
date-based (`screenOutsSince` truncates to a day), which is why the 08-31 row
still counted on 09-14 although it was more than 14×24 hours old; both
in-window rows were flipped.

**What was filed.** reddoor-maintenance#783 asks for the fix that makes the
hand-run SQL unnecessary: store the webhook's bounce classification and the
receiving server's message on the submission, word the alarm by that
classification instead of always blaming the address, give the operator an
acknowledge action, and feed client-rejected submissions back into the spam
classifier so fewer of them are sent in the first place.

Nothing in this repo changed except this entry.

## 2026-10-04 — Off Slice Machine, onto the Prismic CLI (reddoor-maintenance#1090)

Phase 4 of the fleet migration (reddoor-maintenance
`docs/prismic-migration-plan-2026-10.md` §9), ported from reddoor-starter#166.
Slice Machine is deprecated by Prismic since 2026-09-18; models are now edited
in the Type Builder and the generated files come from `pnpm prismic:gen`.

**Types moved to the project root, and svelte-check stopped seeing them.**
The CLI writes `prismicio-types.d.ts` at the root, outside SvelteKit's
`src/**` include, and nothing in espada imported the old file by path (the
starter's `prismicio.ts` does, which is why the starter never hit this). So
`Content.RichTextSlice` vanished and `[uid]`'s `entries()` lost its typed uid:
2 errors. `src/app.d.ts` now imports the file; without that line the same 2
errors return.

**No framing change was needed.** The template widens `frame-ancestors` on
`/slice-simulator`, but espada never opted into the central CSP and sets no
X-Frame-Options anywhere, so the Type Builder can already frame the route.
Measured from `vite preview` (`/slice-simulator` and `/about`, `/contact`, `/`:
neither header on any) and on espadarealestate.com (same).

**A stale model, found by regenerating.** The new types add
`FormRepliesDocument`: `customtypes/form_replies` arrived with the starter's
form work and the committed Slice Machine types were never regenerated after
it. The `prismic-codegen` job exists for that case; it passed on this tree and
went red with an un-regenerated field added to the RichText model.

The nightly drift sweep read espada's 3 models as matching Prismic at
`3444ba4`, the base of this change, so nothing was owed to Prismic first.

## 2026-10-19 — SvelteKit 3 and adapter-netlify 7, config in the `sveltekit()` plugin (reddoor-maintenance P1-53, replaces #83 and #84)

Renovate's two PRs could not land apart: adapter-netlify 7 peers kit `^3`, and kit 3 stops `svelte-kit sync` on `config_file_unsupported` while a `svelte.config.js` exists. So this is one change. Espada is factory-shaped (`createSvelteConfig` from `@reddoorla/maintenance`), so the config became `createKitConfig` in `sveltekit.config.js`, which needs maintenance `^0.109.0` (from `^0.95.1`; the first version whose peer range allows kit 3). Nothing else that bump changed broke here. The `kit` keys moved up one level unchanged: the adapter with `edge: false, split: false`, and `prerender.handleEntryGeneratorMismatch: "ignore"` for the `/contact` entry `[uid]` still generates. Svelte went to `^5.57.1` because the lockfile held 5.57.0, one patch below kit 3's peer.

Espada never set `prerender.origin`, and the sitemap builds its URLs from `SITE_URL`, not `url.origin`. So the starter's `productionOrigin` pieces were not needed and `paths.origin` stays unset. Built with `URL=https://espadarealestate.com`, none of the 9 `.html/.xml/.txt` files under `build/` contains `sveltekit-prerender`, before or after. The before and after builds produce the same file list, a byte-identical `sitemap.xml`, and the same `<title>`, `<meta>` and canonical tags on `/` and `/about`.

The one change that would have shipped green and broken is the env list. Kit 3 exposes only the variables declared in `src/env.ts`. The contact action read `FORMS_INGEST_URL` and `FORMS_INGEST_TOKEN` through `$env/dynamic/private`, and `ContactForm` read `PUBLIC_TURNSTILE_SITE_KEY` through `$env/dynamic/public`. With no declaration, all three are `undefined` and the form stops delivering leads. The starter's three declarations cover exactly what espada reads, and every reader moved to `$app/env/*`. A `vite preview` of the build with the three set answered `/health` with `{"ok":true,"prismic":"ok","forms":{"ingestUrl":true,"ingestToken":true,"turnstile":true,"testMode":true}}`.

The root layout imported `page` from `$app/stores`, which kit 3 removed. It now uses `$app/state`. The mutation showed what the old import does on kit 3. It did not throw `app_stores_removed` as expected: `page.data` came back undefined, so every page 500'd on `meta_title`. The `preview` matcher moved from `src/params/preview.js` to `src/params.ts` and now returns the segment or `undefined`. Lifted as written, it would return `false` for every other first segment, and kit 3 counts `false` as a match. The built site answers `/preview/about` 200 and `/xyz/about` 404. `PrismicPreview` became the starter's local copy (#188), because `@prismicio/svelte` 2.2.1 ends a preview with `goto(…, { noScroll })`. Kit 3 rejects that in dev and resets scroll in production. Smaller changes: `$app/environment` became `$app/env`, the `/dev` 404 uses `error(404, "Not found")`, and `tsconfig.json` extends `$app/tsconfig` with its own `include`.

The gate is `tests/kit-config.spec.ts`. It is the starter's `kit-config.test.ts` as a Playwright spec, because Playwright is the only runner `pnpm test` has here, and it needs no browser. It asserts what espada's config actually holds (the Netlify adapter and the mismatch handler; espada has no CSP, and the gate does not check for one), plus one test the starter lacks, for the matcher. It passed on the migrated tree (10 tests) before any mutation was run. Then each mutation below turned it red, and the restored tree went green again:

- A restored `svelte.config.js` failed the run: kit refused to start the dev server (`config_file_unsupported`).
- `$app/stores` back in the layout failed the dev server on `meta_title`. Put in `ContactForm`, which the probe does not load, it failed the gate's own test.
- `paths.origin` failed the origin test.
- `FORMS_INGEST_TOKEN` removed from `src/env.ts` failed the declaration test.
- The kit 2 boolean matcher failed the matcher test.

svelte-check reports 0 errors and 0 warnings both before and after (467 files before, 480 after: the new `include` adds the root files and `tests/`, and the gate is one more file). The build's one new warning is kit 3's `config_option_deprecated_alias`, for the `$lib` alias that `createKitConfig` has to add until the site moves to `#lib`.

**Review round 1 found that the origin test never simulated Netlify.** It set `URL` but not `NETLIFY` or `CI`, so `paths.origin` gated on `process.env.NETLIFY`, which is the starter's own idiom, passed all 10 tests while a Netlify build would 403 the contact form on every other host. Both the spawned child and the in-process check now run with `NETLIFY` and `CI` set. The `NETLIFY`-only gate, the starter's `CI || NETLIFY` gate and the unconditional case each turn it red.

## 2026-10-20 — `staging` recut, and Renovate on the staging flow (#95, `9889f01`, into `staging`)

P1-53's promotion merge deleted `staging`: `delete_branch_on_merge` removes a PR's head on merge, and `staging` had no ruleset to stop it. `main-gate` stayed on `main`, and it admits only a PR from `staging` or a Renovate patch or minor labelled `fast-track`. So Renovate's majors (#92, svelte-gestures 5; #91, `@prismicio/svelte` 3) and non-major group (#76) failed it. `staging` was pushed back at `main`'s head (`6b8eb7b`, 19:31Z), and Netlify already listed it in `allowed_branches`.

#95 makes `renovate.json` extend `renovate-staging-flow` after `renovate-config`, as vida-legacy-foundation, 29-navy and beachfront-dentistry do. The preset sends majors and lock-file maintenance to `staging` and labels patches and minors into `main` `fast-track`. **It does nothing yet.** Renovate reads its config from the default branch, and this repo's `renovate.yml` sets no base or config path, so the file takes effect at the next promotion. The order is the operator's: the `staging` ruleset first (otherwise Renovate could automerge lock-file maintenance into an unprotected `staging`, and the promotion merge would delete `staging` again), then the promotion, then `main-gate` as a required check on `main`, which today requires only `ci / ci`.

The validator (`renovate-config-validator --strict`, renovate 44.172.1) passed the file and failed a copy carrying `nonsenseOption: true` with exit 1. It does not resolve presets, so the preset's existence was checked separately (HTTP 200). `main-gate` refused a probe PR into `main` from a non-staging head (reddoorla/1836dig#36, closed unmerged); its file is byte-identical here. No promotion has run under `main-gate` in this repo yet, so its pass on a `staging` head is still unobserved. The record for all three repos is reddoor-maintenance's `docs/journal/2026-10-20-1945-staging-recut-three.md`.

## 2026-10-21 — `main-gate` waits for the activity feed to reach the PR head (`claude/main-gate-activity-retry`, into `staging`)

`main-gate` proves that only `reddoor-renovate[bot]` pushed to a fast-track branch by reading the repository activity feed, and that feed is eventually consistent. On 2026-10-21 it listed nothing 22–24 seconds after Renovate created the branch for reddoorla/la-homelessness-initiative#65, a vite security patch, so the gate failed closed and the PR sat red until it was re-run by hand. The file here is now reddoor-maintenance's template from reddoorla/reddoor-maintenance#1625, byte for byte. It trusts the feed only once the newest entry is the PR's head commit and the feed lists a `branch_creation`, reading again for up to 60 seconds before it fails closed. Retrying merely until the feed was non-empty was the first draft, and review rejected it: a partly filled feed could show Renovate's creation without a stranger's later push. The stranger-pusher check is unchanged. `pull_request_target` runs `main`'s copy, so this takes effect at the next promotion. The test, the mutations and the live dry run are in reddoor-maintenance's `docs/journal/2026-10-21-1440-main-gate-activity-retry.md`.

## 2026-11-03 — main brought into staging, lockfile merged by pnpm (this PR)

`main` (`a1eef4e`) and `staging` (`2fc60c9`) conflicted in `pnpm-lock.yaml` and nowhere else, by `git merge-tree --write-tree --name-only`: Renovate's non-major group lands on `main` while lock-file maintenance and majors land on `staging`, and git merges a lockfile as text. That left the promotion #113 dirty. The branch was made with maintenance's `scripts/staging-bring-main.mjs` (reddoorla/reddoor-maintenance#1912): `main` merged into a branch cut from `staging`, `package.json` as git merged it, and the pinned pnpm 12.5.1 merging its own lockfile conflict. `pnpm install --frozen-lockfile` is clean on the result. It lands as a merge commit, never a squash, so `main` is a parent and the promotion has nothing left to merge; the promotion stays the operator's.

## 2026-11-04 — svelte-select and svelte-gestures leave: nothing had imported them since June (#115)

Both packages had been dead since 2026-06-04. That day `61ebb91` deleted `StyledSingleSelect`, `StyledMultiSelect` and the six sliders, and left `package.json` alone. On 11-04 the operator chose removal over Renovate's majors: `svelte-select` 6 is a Svelte 5 API rewrite for a package nothing renders, and `svelte-gestures` 5 is a bump that would change only the lockfile (workspace `decisions/2026-11-04-1740-select-gestures-keep-or-replace.md`). The lockfile lost 46 lines: those two, plus `svelte-floating-ui` and its three `@floating-ui/*` dependencies, which came in only through `svelte-select`, and nothing else. `src/global.d.ts` existed only to type `onswipe` for `svelte-gestures` v4, so it goes too.

One belief corrected on contact. The brief said to delete the CSS block opening at `app.css:215` whole. That block also held the global `::placeholder { color: #ababab }` rule, which colours the live contact form's five placeholders (`FullWidth/ContactForm.svelte`). It stays, with a comment saying what it styles. Everything else in the block was select-only, plus `input[type="textarea"]::placeholder`, which matches nothing.

This went first on the cockpit's word, at 10:07am PT. No Font Awesome → lucide worker had started, and that port, in Espada's phase-2 majors turn, branches from this.

Proof, after a fresh install in a new clone:

- `grep -rn "svelte-select\|svelte-gestures" src` is empty.
- `pnpm lint` is clean, `pnpm check` gives 0 errors and 0 warnings, `pnpm build` passes, and `pnpm test` passes 23 of 23.
- Re-adding `import { swipe } from "svelte-gestures"` to `slice-simulator/+page.svelte` turned `pnpm check` red, and so did `import Select from "svelte-select"`: `Cannot find module`, 1 error each.
- An Opus review of this diff found it clean except for one minor: this entry had left out the three `@floating-ui/*` lockfile removals. That is fixed here.

## 2026-11-04 — `@prismicio/svelte` 3 (#106, `b14a1b8`), and Font Awesome leaves (#116, `5788440`)

Fleet majors phase 2, group B (the workspace's `briefs/2026-11-04-fleet-majors/`). Both changes were built on #115, the svelte-select and svelte-gestures removal.

`@prismicio/svelte` 3 needed no code change, so Renovate's PR landed as Renovate opened it. `src/routes/slice-simulator/+page.svelte` already used the v3 `{#snippet children({ slices })}` form, nothing imported `SvelteRichTextSerializer`, and kit was already on `^3.0.0`. The mutation was to put the v2 `let:slices` slot form back, and `svelte-check` went red (`'$$_rotalumiSecilS0.$$slot_def' is of type 'unknown'`). The prerendered HTML was identical on 6 of 7 pages after normalising. The seventh, `/slice-simulator`, is the editor's route, and the only change there was that `class="slice-simulator "` lost its trailing space. No page renders a SliceZone, so v3's `prismic-slice-start` markers appear nowhere: the raw count is 0 on staging and on production.

Review round 1 was minors only, filed as #117. The one worth knowing: the local `PrismicPreview.svelte` copy still loads Prismic toolbar v4, because it calls `getToolbarSrc(repositoryName)`, while upstream v3's component asks for toolbar v5. v3's `/api/preview` honours a `?path=` that only v5 share links carry, so today's behaviour is unchanged. It changes when the copy is replaced with upstream's, so test previews end to end then.

The operator's direction for Font Awesome was to port to `@lucide/svelte`, or to remove it if nothing used it. Nothing had imported it since `61ebb91` ("remove 21 dead/unused components"), so it was a removal. The census undercounted by one package: there were five, and the fifth was the Svelte wrapper, `@fortawesome/svelte-fontawesome`. A case-insensitive grep for `fontawesome`, `FontAwesomeIcon` and `fa-` found only the two `package.json` lines. Putting an import back gives `Cannot find module` in `svelte-check`. All 7 prerendered pages were identical, and every `_app` file except `version.json` was byte-identical.

Before the promotion, `main` was brought into `staging` with maintenance's `staging-bring-main.mjs` (#118, `e906e71`). `main`'s only missing commit was the previous promotion's merge commit, so the merge changed no file. `staging--espada-texas.netlify.app` at `5788440` matched `espadarealestate.com` on all 6 sitemap routes, `/health` and a 404, after normalising.

## 2026-11-09 — `/dev/animate-in` declared absent, so the fleet a11y scan stops counting it against coverage (into `staging`)

The fleet's weekly accessibility sweep scans two routes on every site: the starter's `/dev/a11y-fixtures` page and its `/dev/animate-in` demo. This site was never built from a starter that had the second one, so `src/routes` has no `dev/animate-in` directory on `main` or `staging`. Since reddoor-maintenance#1902, a fixture missing from the source counts against the scan's coverage unless the site says so in `package.json#reddoor.absentFixtures`. The 11-09 sweep stored Espada as "1 of 2 routes", and the cockpit put "accessibility scan reached only 1 of 2 routes" in the operator's Needs-you list at Attention. The operator chose to clear it by declaring the fixture here, in the exact form ERP Industrials, MSOT and Vineyard Custom Homes already use. It also clears espada#89, filed for the same line on 2026-10-19, when it was only the difference between `pass` and `warn`.

Checked through maintenance's own reader (`readSiteConfig` in `src/audits/util/site-config.ts`): this branch reads `{"absentFixtures":["/dev/animate-in"]}`, the same as medical-solutions-of-texas (the known-good input), and `main`'s `package.json` reads `{}`. The declaration excuses nothing that exists: a fixture listed here but present in the tree is scanned as before. The item leaves the cockpit only after `main` carries this and the next weekly `fleet-a11y` run stores the site as 1 of 1.

## 2026-12-10 — `main` merged into `staging` so the `cross-spawn` fix can be promoted (branch `claude/bring-main-cross-spawn-2026-12-10`)

The 12-10 cockpit flagged this site with one critical and two high advisories, all three in `cross-spawn` (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f; Windows-only command and argument injection), reached only through `eslint` in dev tooling. The card asked for a pnpm override. Measured first, it was not needed: `staging`'s lockfile already resolved `cross-spawn` 7.1.2 (Renovate's 12-01 lock-file maintenance), which clears all three (fixed `>=7.1.1`), and only `main` still had 7.0.6. The staging-flow preset sends lock-file maintenance to `staging`, so a transitive fix reaches `main`, which the nightly audits, only through a promotion. The belief corrected: "still present after the lockfile window" did not mean Renovate had failed. It meant the window's output was waiting on `staging`. The operator chose promotion over an override (reddoor-workspace `decisions/2026-12-10-1817-cross-spawn-fixed-on-staging-awaits-promotion.md`).

This merge is the bring-main step before that promotion: `main` d2a9d82 into `staging` c82f3c7 by maintenance's `scripts/staging-bring-main.mjs` (it checks that no dependency went back a version on either side, and found none). Re-resolving the lockfile also took 39 package versions that neither branch had, newer in-range releases from the registry, among them `@sveltejs/kit@3.5.2`, `rolldown@1.5.0`, `typescript-eslint@8.75.0`, `vite@8.4.2`. They reach production with the promotion, and this PR's CI and the staging deploy are where they are first exercised. From `main` the merge brings `.github/workflows/renovate.yml`, `.nvmrc`, `pnpm-lock.yaml`. On the merged tree `cross-spawn` is 7.1.2 only, and neither `pnpm audit` nor `pnpm audit --prod` reports any `cross-spawn` advisory. Three moderates remain in the full audit and are out of this card's scope. The promotion PR to `main` is the operator's to merge.

## 2026-12-22 — `/login` and one `/about` headshot go through the image pipeline (PR into `staging`)

Two raster imports were the only ones in `src/` without `?as=run`, so they
skipped the image pipeline and the pages served the full-size files. Measured on production today at 1280 wide: `/login` transferred
13.70 MB, of which the hero `stripMall.jpg` was 13,456,267 bytes (4096 px wide,
drawn at most 1280); `/about` transferred 1.90 MB, of which `brent.jpeg` was
1,266,650 bytes (2490 px wide, drawn 589). `SubHero` renders the string branch
with `loading="eager" fetchpriority="high"`, so the 13 MB file was also the
page's LCP request.

The fix is the suffix on both imports. `SubHero` and `SquareImage` already
branch on `typeof src === "object"` and give the two branches the same classes,
and every other page takes the object branch, so nothing else changes. Measured
on a local production build against production, image bytes per page:
`/login` 13,458,438 → 157,240 at 1280, → 49,460 at 900, → 14,339 at 390;
`/about` 1,603,802 → 380,092 at 1280, 1,502,372 → 280,833 at 900,
1,332,515 → 73,376 at 390. Page height and the two images' boxes are identical
at all three widths (`/login` 1213, 1251 and 1217 px tall; `/about` 7310, 5912
and 7614), and the mean pixel difference over the image regions is 0.8 to 2.6
of 255, which is re-encoding.

What hid it: the smoke suite checks that routes render, the a11y gate scans a
fixture page, and Lighthouse in this repo scores that same fixture, so no gate
ever weighed a real page. The 11-25 fleet spot check loaded `/login` and saw 200. Found by the 12-22 Reddoor-wide review (slice F03), which summed
`content-length` per page.

What does change for a visitor, found by the review and not by my first
check (which ran at device scale 1 and at most 1280 wide): the pipeline's
widest file is 1920 px, so on a screen that wants more than 1920 image pixels
(a 2x laptop, a 1440p or 4K monitor) the `/login` hero is now upscaled where
the 4096 px original was downscaled. That is how the other three heroes
already behave, under the same 30% black overlay. Both images also gain the
blur-up placeholder and `width`/`height` attributes the other images have, and
the headshot becomes `loading="lazy"` like its seven siblings. A 2560 px rung
for heroes would be a site-wide choice and is not made here.

Not done here: the source photos under `src/lib/assets` are still 160 MB and
make the build take about four minutes (this build took over fifteen in a busy
container); re-encoding them is a separate change.

## 2026-12-22 — Without JavaScript the splash scrim no longer covers every page (F03-04)

The layout server-renders a full-screen scrim (`fixed w-screen h-screen z-40`, `#140F09`) because `isTransitioning` starts `true`, and on a first load only `onMount` clears it. So a visitor with scripting switched off got the scrim and nothing else: a dark blank page on every route. The Reddoor-wide review found it (slice F03, finding F03-04) in the live `/about` markup, where the only `<noscript>` was the Typekit link.

The scrim now carries a class, `splash-scrim`, and `app.html`'s existing `<noscript>` gains one rule, `.splash-scrim { display: none }`. A browser applies `<noscript>` content only when scripting is off, so a visitor with script sees exactly what they saw before: the same scrim, the same 250 ms minimum and the same 700 ms fade. There is no CSP on this site to refuse the inline style (that absence is its own finding, F03-09; whoever adds a CSP must allow this rule or move it to a stylesheet).

`tests/smoke/no-js.spec.ts` loads `/` with `javaScriptEnabled: false` and asserts the scrim is in the markup (count 1) and hidden. The count matters: without it, renaming the class would leave the test measuring nothing and passing. The first version ran all six smoke routes; review round 1 measured `/about` taking 22.6 s of the 30 s limit on a cold dev server and 5 timeouts in 18 repeats, so it is one route now. The scrim and the rule both come from the layout and `app.html`, which every page shares, and the deploy preview showed the rule on all six routes and the 404. Mutants: with the `<noscript>` rule removed the test goes red on `toBeHidden`; with the class renamed on the div only, red on the count.

Not done, and still open: `<noscript>` applies only when scripting is switched off. A visitor whose scripting is on but whose bundle is blocked, fails to load or throws before `onMount` still gets the scrim for good; fixing that means taking the scrim out of the server render or clearing it without the bundle. My first draft of this entry said this PR covered those visitors too, and review round 1 caught it. Below 1024 wide the menu button is script-only, so a visitor without script on a phone can read the page they landed on but has no header navigation. And the scrim still costs script visitors the wait before first paint on every page. Removing it from the server render is a visible design change and is the operator's call.

Lands on `staging`. Production gets it when the operator promotes `staging` to `main`.

## 2026-12-22 — `/home` answers 404 instead of a blank page (F03-07)

The Reddoor-wide review (slice F03, finding F03-07) found a live blank page. Prismic holds six `page` documents; five have a named route folder and the sixth, `home`, is served at `/`. The `[uid]` catch-all's `entries()` listed all six, and its `+page.svelte` is an empty `<script></script>`, so the build also wrote `build/home.html`, which production serves at `/home`: 6,553 bytes, a 200, with the five nav labels as its only text and `<title>Espada</title>`. CLAUDE.md warned about this trap for any future uid and did not know the one page it had already caught.

The catch-all's `load` now answers 404 for every uid and has no `entries()`. Nothing real was served by it: every page on this site is a named folder, and an unknown path already reached this load and got its 404 from the failed Prismic lookup. `handleEntryGeneratorMismatch: "ignore"` in `sveltekit.config.js` existed for this one generator, which emitted `/contact`, a route that is not prerenderable. The named routes keep their own `entries()`, and each of those emits only its own path, so nothing is left to mismatch and the option is gone (the clean build below passes without it), and `tests/kit-config.spec.ts` no longer asserts it.

`sitemap.xml` used to map every `page` uid to `/<uid>`, which would advertise the next folderless document. It now lists only the six uids that have a route (`PAGE_PATHS`), so a new page needs its folder and its line there. Today's output is the same six URLs.

Measured on a clean build (5m00s): no `build/home.html`; `build/sitemap.xml` holds the same six `<loc>` lines as staging's. The 404 case in `tests/smoke/pages.spec.ts` now also requests `/home` and expects 404: that spec and `tests/kit-config.spec.ts` pass, 17 of 17 (the suite's other 7 tests, the no-script and Vimeo specs, ran in CI and not locally). Mutant, the old `load` and `entries()` put back: that case goes red, "HTTP status for /home, expected 404, received 200".

What a visitor sees: someone who types `/home` gets the site's 404 page and not an empty one. No link on the site points there and the sitemap never listed it. `/preview/home`, the same blank page through the optional preview segment, answers 404 too, as do `/HOME` and `/home.html`, which used to reach the static file. The 404 page itself is kit's bare default here (a status and a message under the nav); making it useful is a separate, visible change.

Not done: `/home` is not redirected to `/`. A redirect is a choice about a URL nobody links to, and the finding asked for the 404.

Lands on `staging`.

## 2026-12-22 — A `cookie` pin that matches nothing and three `allowBuilds` lines with no package are gone (F03-19)

The Reddoor-wide review (slice F03, finding F03-19) ran `pnpm why` on each pin in `pnpm-workspace.yaml`. The `cookie@<0.7.0` override matches nothing: the tree holds one `cookie`, 2.0.2, which `@sveltejs/kit` 3.5.3 asks for as `^2.0.1`. Its comment said kit "still declares ^0.6.0", which stopped being true with kit 3. `allowBuilds` named `@scarf/scarf`, `esbuild` and `protobufjs`; none of the three is a package in the lockfile (`esbuild` appears only as vite's optional peer; `sharp`, the control, is there at 0.35.6).

This removes the override, its comment, and the three `allowBuilds` lines, and leaves a note of what went and why. The `sharp` override stays: `imagetools-core` 6 still declares `^0.33.1`.

Proof that nothing moved. In place: `pnpm install --frozen-lockfile` refuses the old lockfile (`ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`); `pnpm install --lockfile-only` changes one line of `pnpm-lock.yaml`, the `cookie` entry in its own `overrides:` list, and no resolved version; the frozen install passes after. From scratch, with no lockfile and the new file: `cookie` 2.0.2, `sharp` 0.35.6, and no `esbuild`, `protobufjs` or `@scarf/scarf` at all. Review scanned the 236 installed packages and found none with an install script, `sharp` 0.35.6 included (its binary arrives as a platform package), so today no `allowBuilds` content could stop the install; CI's clean install passing confirms it and proves nothing more.

One consequence to know: pnpm fails an install when a package with a build script is not listed in `allowBuilds`. With the `@scarf/scarf: false` line gone, a future dependency that brings `@scarf/scarf` back will stop the install until someone lists it, where before it was silently refused. That is the safer of the two behaviours, and the new comment in the file says so. Review reproduced it on pnpm 12.5.1: an unlisted package with a postinstall script ends the install with `ERR_PNPM_IGNORED_BUILDS`.

One thing for the next promotion: `main`'s lockfile still carries the `cookie` line, and a lockfile with that line fails a frozen install against this file. A normal merge of `staging` into `main` drops the one line cleanly; resolving a `pnpm-lock.yaml` conflict by taking `main`'s side whole would turn CI and the Netlify build red.

`pnpm audit` is the same before and after: 1 critical, against pnpm itself (12.5.1 from `packageManager`; GHSA-jg5c-8mvg-5wph, fixed in 12.10.0). It is new today, has nothing to do with these pins, and is a fleet change recorded for the review, not made here.

Not done: `minimumReleaseAge: 0`, which turns off pnpm's release-age hold. The finding names it and asks for no change; whether the hold should be on is a fleet decision.

No runtime code, no rendered byte. Lands on `staging`.

## 2026-12-22 — pnpm 12.30.1, past a critical advisory against pnpm itself

The Reddoor-wide review's F03 slice found the package manager itself on the audit list: `packageManager` pinned pnpm 12.5.1, and GHSA-jg5c-8mvg-5wph ("pnpm v12 global-virtual-store escape", critical, `>=12.0.0 <12.10.0`) lets a malicious dependency's version string write files outside the store. It needs `enable-global-virtual-store=true`, which is off by default and which this repo does not set, though the advisory says pnpm turns it on for its own package-manager installs and runtime shims. The exposure is to the machines that install (CI, Netlify, a laptop), not to a visitor. The operator said yes to the bump on 12-22.

The pin is now 12.30.1, the newest 12.x (published 12-17), not the 12.10.0 floor: the floor is eleven weeks old, and Renovate will not move the pin routinely, because the org preset disables pnpm minors and patches. Only a major or a security alert gets through, and one did while this was being written: Renovate's own security PRs, to 12.10.0, opened here as #150 (into `main`) and #151 (into `staging`). `package.json` is the only place the version is written by hand; CI's `pnpm/action-setup`, the codegen job's corepack and Netlify take it from there (Netlify's own version was not read from a build log; its deploy preview built).

`pnpm-lock.yaml` has two YAML documents, and only the first one changed: the one pnpm keeps about itself. It moves from 12.5.1 to 12.30.1 and gains two platform builds (linux loong64, netbsd x64). The second document, the site's own dependencies, is byte-identical (103,431 bytes), so no package a build or a visitor gets has moved. The header has to move with the pin: with the old one, `pnpm install --frozen-lockfile` stops with `ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE`. My first draft said the opposite, because I had run `pnpm -v` first and that alone rewrites the header; review caught it and a clean folder settled it.

`pnpm audit`: 1 critical before, "No known vulnerabilities found" after. From a clean tree on Node 24.24.0, the four gates were run: lint, svelte-check, build and `pnpm test` (24 specs). `ERR_PNPM_IGNORED_BUILDS` did not appear; `allowBuilds` is unchanged.

One thing for the next promotion: a `pnpm-lock.yaml` conflict resolved by taking `main`'s side whole puts an older header under a 12.30.1 pin, and every frozen install (CI) then fails. Keep `staging`'s side of the header, or run a plain `pnpm install` and commit what it writes. `staging` already conflicts with `main` in the lockfile's dependency document without this change (svelte 5.61.1 against 5.63.0, among others); if #150 merges into `main` first, the header conflicts too.

No runtime code, no rendered byte. Lands on `staging`.

## 2026-12-24 — A visitor who leaves only a name and a phone number can send the contact form (F03-05)

The form shows five boxes and marks none as required, so it invites a name and a phone number and nothing else. The central ingest refuses a submission that has neither an email nor a message, and the visitor was then told "Something went wrong sending your message. Please try again.", which could never work. The Reddoor-wide review found it (slice F03, finding F03-05).

A phone-only submission now carries one line in the message field, "No message left. Please call.", which is what the ingest needs and what the client reads in the notification beside the name and number. The ingest rule itself is shared by every fleet site and was left alone. The finding's own fix was to make the email box required; that would have turned the same visitor away more politely. Run through the real normaliser and spam scorer in reddoorla/reddoor-maintenance, the phone-only lead is accepted and scores 0. The line is 29 characters on purpose: from 40 up, the ingest compares messages across submissions to find copied spam, and this one is the same every time.

A form with no email, phone or message is now refused here and never sent. One failure message used to say "try again" and the other to email us, on a site that publishes no address; both now give the phone number from the page's own footer, 210.905.0500, and the failed-send one says what to check: "We couldn't send your message. Please check that you've left a complete email address or phone number, or call us at 210.905.0500." A message with no email or phone still goes through, as before.

The action's options moved to `src/lib/server/contact-action.ts` so that `tests/contact-form.spec.ts` can run the real action against a stand-in ingest: `$app/env/private` does not resolve outside Vite, so nothing in the page's own server file could be tested. No test here had ever run the form before.

One mistake worth keeping: the stand-in first answered `{ id }`, and the shared client counts a send as good only on `{ ok: true }`, so the name-and-phone test was red whatever the code did. The first round of mutations proved nothing for that test and was run again.

Not done, and still true: with JavaScript off, a refused form comes back empty; the boxes have placeholders and no labels (roadmap R80's accessibility batch). Turnstile is unchanged and stays advisory. An address like `ana@gmail` passes the browser's own check and is refused by the ingest, phone number or not; the message says "complete" for that visitor.

Review (three lenses) found minors only, all folded in: that word, a wrong sentence in this entry, and three things no test held, the probe's `testMode` marker, the line's length, and the reply copy and source URL.

## 2026-12-24 — The splash scrim clears itself when no script arrives (F03-04, the open half)

reddoorla/espada#147 cleared the scrim for a visitor with scripting switched off and left the other case open: scripting on, but the bundle blocked, failed or thrown before `onMount`. That visitor still got a dark page for good. The operator chose the remedy on 12-23: fade it in CSS.

`.splash-scrim` now carries a CSS animation that waits 2.5 s and then fades over 700 ms to `opacity: 0`. It is a fallback under the script's own fade and not a replacement for it, because how the intro looks with script is a design call. The 2.5 s comes from production, sampled every frame on `/`, `/about` and `/contact` at 1280 and 390: script starts its fade 0.46 to 0.65 s after the scrim appears on a fast connection, and 0.67 to 1.92 s at 200 KB/s with 150 ms of latency. A visitor whose script takes longer than 2.5 s now sees the page before the script is ready, where they used to go on seeing the dark screen; when the script does arrive, it fades from whatever opacity is left and does not bring the scrim back.

Review found the case I had reasoned away. I took every navigation to make a new scrim with a new timer. A click during the intro's own fade makes Svelte reuse the element instead, so the CSS timer, already well along, ran inside the navigation's scrim: the screen went dark, half cleared, jumped back to dark and snapped away. The layout now switches the CSS animation off at the first navigation, since script is plainly running by then. Round 2 found that was half a fix: Svelte also keeps the opacity it read when the first fade began, so after a late script the reused scrim cut to clear instead of fading. The scrim is now two layers, the CSS timer on the outer and script's fade on the inner, and neither can read the other's state.

The `<noscript>` rule from #147 stays, so a visitor with scripting off never waits.

One trap. Under `prefers-reduced-motion` the first version set the duration to `1ms`, and the scrim never quite cleared: the animation finished a rounding step short of its end, and `forwards` held opacity 1e-13 for good. `0s` ends exactly. (That version also ended in `visibility: hidden`, which made a late script's fade snap at the end; it is gone, and the scrim never took clicks anyway.) The test runs both motion settings because of this.

`tests/smoke/scrim.spec.ts` aborts every script file, expects the scrim fully clear and still in the page (so CSS did it), and holds the 2.5 s; a second test holds that the timer is off after a navigation. Mutants, all red: the animation removed, the rule made to depend on a class that only script adds, the delay set to 0, and the navigation guard removed.

Not done: the header's menu button below 1024 wide, the About page's "Show bio" and the accordions still need script.

Lands on `staging`.

## 2026-12-24 — `main` brought into `staging` for the promotion

`main` had two Renovate merges `staging` lacked, #142 and #150. Maintenance's `staging-bring-main.mjs` stops when anything but the lockfile conflicts, and `package.json` conflicted too, on the `packageManager` line: 12.10.0 from `main`, 12.30.1 here. 12.30.1 stays, because it is the one past the critical advisory (#152).

`pnpm-lock.yaml` was regenerated by pnpm 12.30.1 from the merged manifest. Taking `main`'s side whole would have broken CI: its lockfile was written by the other pnpm and still has the `cookie` override dropped in #149, and a frozen install refuses it (tried, as a control). Regenerating also took 42 newer in-range versions that neither branch had, among them `@sveltejs/kit` 3.7.0, `@sveltejs/adapter-netlify` 7.1.2, `vite` 8.4.6 and `rolldown` 1.6.0. They reach production with the promotion.

## 2026-12-24 — Each photo is converted once, not four times, and CI's a11y step stops timing out (#153)

> Superseded in part by 2026-12-26 — Dev reads the build's photos, and Prismic previews use the upstream component.

`ci / ci` went red whenever GitHub handed out a slow machine: "Timed out waiting 300000ms from config.webServer", 9 of the 36 runs counted that morning since 12-22, every one with a `pnpm build` of 294 s or more. The a11y gate makes its own build, because it needs the test-only `/dev` pages, and it has 300 s to do it. Nearly all of a build here is svelte-img turning each photo into up to nine files, and vite-imagetools 6 has no cache, so the server pass and the client pass of both builds each did that work again.

`image-cache.ts` wraps svelte-img's `imagetools()` and keeps each import's finished files in `node_modules/.cache/svelte-img` (29 entries, 40 MB). Measured in a 4-core container: a build takes 301 s before; 147 s with an empty cache, because the second pass reads what the first wrote; and 6 s after that, the gate's build with its extra flag included. The 300 s limit and the a11y assertions are untouched.

On CI the a11y step took 168 to 303 s across the last 14 runs before this, two of them red. It took 24 s on this branch, and 29 s on a commit with an image missing its alt text, which it failed as it should (run 51658886939, reverted).

The output is the same. All 250 image files match the old build in name and in content, and all 310 files match once SvelteKit's per-build version id is taken out. The prototype swapped the names of `starbucks.jpg` and `starbucks2.jpg`, which are the same photo twice; the file name is now part of the key, which costs one extra conversion and removes the swap.

The key is the photo's bytes, its name, the import query, the options, and the installed versions of svelte-img, vite-imagetools, imagetools-core and sharp with its bundled libraries, read from `node_modules` and not written by hand. Options needed care: `JSON.stringify` turns a `URLSearchParams` or a function into nothing, so two different sets of widths would have shared a key.

Two defects found on the way. The prototype put new file handles into the saved code one after another, which could replace a handle it had just written; it is one pass now. My first pattern for a handle stopped at the first `__`, but a handle is 22 characters of letters, digits, `$` and `_`, so at least one in 200 would have been cut short and shipped a broken image address in a green build. No handle in the real build had it; reading a saved file showed it.

Review found a third: a damaged entry failed every later build until someone deleted the folder. It now counts as a miss and is replaced, and a cache that cannot be written is a warning.

And one that misled me: the new spec first built its little sites under `test-results/`, and with it in the suite six smoke tests failed, most of them "a key press mounts the Vimeo player" and its siblings. That looked like the sandbox blocking Vimeo, but the same tests passed on the untouched branch. I then blamed files appearing in a folder the smoke specs' dev server watches; review showed that was wrong too. Vite gives a root that has no `package.json` the cache folder of the nearest one above it, so my spec's own dev server took over this project's `node_modules/.vite` while the smoke specs were using it, and their pages could no longer load kit's client. With its own `cacheDir` the same spec under `test-results/` breaks nothing. It now has that, and builds in the system's temp folder as well.

Dev is untouched: it serves photos from memory and never reads or writes the cache. Nothing prunes old entries. A changed photo or a new sharp leaves the old ones behind, which matters only where `node_modules` outlives a build; delete the folder to clear it.

Slow machines used to fail before `pnpm test` began, and now reach it. There the first load of `/about` or `/contact` on the dev server can pass its 30 s limit and need a retry (#159).

Tried and ruled out before this (12-24): vite-imagetools 10, which has a cache, crashes under svelte-img; shrinking the source photos to 1920 px saves 19 of 232 s.

Lands on `staging`.

## 2026-12-26 — `main` brought into `staging` again, so the promotion can merge

The promotion (#157) was checked and green on 12-24 and not yet merged when Renovate's #144 landed on `main` that evening. After that it conflicted in `pnpm-lock.yaml` and GitHub would not merge it. The operator chose to refresh it with #158 in it.

Maintenance's `staging-bring-main.mjs` stopped: pnpm's own merge of the two lockfiles kept a pointer to `globals@17.15.0` and dropped the package ("Broken lockfile"). `pnpm install --lockfile-only --fix-lockfile` on the conflicted file got past it, and what it wrote is `staging`'s lockfile, byte for byte. That is right and not a loss: by the script's own check, `main` has nothing newer than `staging`, and `staging` is ahead on 11 packages, `vite` and `rolldown` among them. So all this merge changes is Renovate's pin in `.github/workflows/renovate.yml`.

A check that lied first: I ran the script's regression check with the lockfiles passed in the wrong shape, and it reported none. It reported none for `main`'s older lockfile too, which cannot be true, and that gave it away.

## 2026-12-26 — Dev reads the build's photos, and Prismic previews use the upstream component (`claude/issue-cleanup-16`, into `staging`)

Closes #88, #117 and #159.

**Photos in dev (#159).** The first load of `/about` on the dev server converted its photos on the spot, about 27 s in a 4-core container, so on a slow runner the smoke tests passed only on a retry. CI builds before it tests, so the photos were already in `node_modules/.cache/svelte-img`. Dev now reads them there. It never writes: a photo no build has saved is converted live, as before. Dev emits no files, so the saved code's file handles become addresses under vite-imagetools' own `/@imagetools/` path, answered by a small middleware in front of its own. Its ids are 40 digits and ours are longer, so the two cannot meet. The first version read the saved entry on every request, so clearing the folder under a running server broke every photo until a restart; review found that, and dev now keeps what it has handed out in memory. This corrects the 12-24 entry's "dev is untouched".

**Previews (#117).** The local `PrismicPreview.svelte` existed until `@prismicio/svelte` shipped a kit 3 release; 3.x is that, so the copy is gone. Upstream asks for Prismic's toolbar v5. That made `?path=` reachable: v5 share links carry it, and `redirectToPreviewURL` sends the visitor to it as it came. Every page outside `/preview` is prerendered, so `?path=/about` would show the published page. A link shared from inside a preview already names `/preview/about`, so this is a guard, not a repair. `/api/preview` puts `/preview` in front when it is missing.

A test that lied first: the preview test passed, and then failed under a mutation that could not have caused it. It uses the repository's published ref as its token, and the real v5 toolbar, seeing no editor's session, cleared the cookie while the test looked for it. The toolbar is now blocked in that test and its events are sent by hand. So an editor's own draft, in the real toolbar, is still not covered by anything automatic.

**Config gate (#88).** The origin check also sets `CONTEXT` and `NODE_ENV`, as a Netlify production build does.

## 2026-12-30 — Maintenance tools 0.127.0, and a contact form that does not wait on a hung Prismic

The confirmation email's wording is read from Prismic while a visitor's form is being sent. If Prismic accepted the connection and then went quiet, that read had no time limit, so the visitor waited until the function was killed (reddoorla/hedloc#88). `@reddoorla/maintenance` 0.127.0 gives each read a limit and falls back to its own wording. `reply-copy.ts` now also passes the package's abort signal to Prismic's client. Without that the limit frees the form but not the request: the client shares one in-flight request per URL, so a hung one would hold up later page loads as well.

This site has no unit-test runner, so nothing here pins the signal; the same file is pinned in reddoor-starter.

The prerendered pages are the same HTML before and after.

`main-gate.yml` is the current template: a failure that is not the network's is reported at once instead of after 40 seconds (reddoorla/reddoor-maintenance#1897).

Lands on `staging`. Production gets it at the operator's next staging → main promotion.

## 2026-12-30: the standard security headers, without the subdomain rule (`feat/security-headers`)

This site sent none of the fleet's standard security headers, which is one
reason reddoorla/reddoor-maintenance#1007 stays open. The operator approved them
on 12-30 ("Add the safe headers"), with one left out: our usual
`Strict-Transport-Security` line also covers every subdomain of the client's
address for two years, so a mail or portal host still on plain http would stop
opening. Netlify's own line stays.

Two things a copy of another site's `netlify.toml` would have got wrong. Netlify
applies `[[headers]]` to static files only, so a page a function renders
(`/contact`, a 404) got nothing; `src/hooks.server.ts` now sets the same values,
and the new spec fails when the two differ. And `/slice-simulator` was
prerendered, so it would have carried `X-Frame-Options: SAMEORIGIN` and every
slice preview in Prismic would have failed. It is server-rendered now and names
Prismic as its framer instead.

The spec frames the page in a real browser. Its first version framed
`localhost`, which Chrome refuses from any public page, so the "cannot frame"
cases passed whatever the headers said. It now serves the site under a made-up
public name. With the simulator treated as an ordinary page two cases go red;
with no hook, six of seven.

The review found the spec would have stayed green if the simulator were
prerendered again, because the suite runs on the dev server, where the hook
answers every page. It now also holds `prerender = false`.
