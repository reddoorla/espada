<script lang="ts">
  import PrismicPreview from "$lib/components/PrismicPreview.svelte";
  import { page } from "$app/state";
  import { repositoryName } from "$lib/prismicio";
  import "../app.css";
  import ContentWidth from "$lib/components/ContentWidth/ContentWidth.svelte";
  import espadaLogo from "$lib/assets/icons/logos/espadaLogo.svg";
  import { fly, fade } from "svelte/transition";
  import { onMount } from "svelte";
  import { onNavigate } from "$app/navigation";
  import { whenPageReady, prefersReducedMotion } from "@reddoorla/maintenance/client";
  import menu from "$lib/assets/icons/menu.svg";
  import close from "$lib/assets/icons/close.svg";
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   * @property {import('./$types').LayoutData} [data]
   */

  /** @type {Props} */
  let { children, data } = $props();

  const NAV_LINKS = [
    {
      label: "Property Management",
      href: "/property-management",
    },
    {
      label: "Development & Investments",
      href: "/development-and-investments",
    },
    {
      label: "About",
      href: "/about",
    },
    {
      label: "Contact",
      href: "/contact",
    },
    {
      label: "Investor Login",
      href: "/login",
    },
  ];

  // Last-resort head fallbacks. The Prismic value ALWAYS wins — these only fill
  // in when a page's SEO fields are empty, so every route still emits a
  // non-empty <meta name="description"> and a unique, sensible <title>. Copy is
  // derived from Espada's own homepage/about wording (espadarealestate.com); no
  // invented claims.
  const SITE_NAME = "Espada Real Estate";
  const DEFAULT_DESCRIPTION =
    "Espada Real Estate is a diversified commercial real estate firm with deep roots in San Antonio, Texas — property management, development, and investments.";

  /** Per-route <title> fallback, used only when a doc has no meta_title/title. */
  const TITLE_FALLBACKS: Record<string, string> = {
    "/": "Espada Real Estate — San Antonio Commercial Real Estate",
    "/about": "About — Espada Real Estate",
    "/contact": "Contact — Espada Real Estate",
    "/development-and-investments": "Development & Investments — Espada Real Estate",
    "/login": "Investor Login — Espada Real Estate",
    "/property-management": "Property Management — Espada Real Estate",
  };

  const metaTitle = $derived(
    page.data.meta_title || page.data.title || TITLE_FALLBACKS[page.url.pathname] || SITE_NAME,
  );
  const metaDescription = $derived(page.data.meta_description || DEFAULT_DESCRIPTION);

  let isOverlayVisible = $state(false);
  let isTransitioning = $state(true);
  let hasNavigated = $state(false);

  // false during SSR; the client instance re-evaluates with the real setting.
  const reducedMotion = prefersReducedMotion();

  onMount(() => {
    // Hold the splash scrim until above-the-fold imagery has settled instead
    // of a blind timer: min 250ms so an instant reveal doesn't flicker, max
    // 1200ms (the old timer) so a stalled hero can't wedge the scrim open.
    whenPageReady({ minMs: reducedMotion ? 0 : 250, maxMs: 1200 }).then(() => {
      isTransitioning = false;
    });
  });

  onNavigate(() => {
    hasNavigated = true;
    isTransitioning = true;

    setTimeout(() => {
      isTransitioning = false;
    }, 600);
  });
</script>

<svelte:head>
  <title>{metaTitle}</title>
  <meta name="description" content={metaDescription} />
  <meta property="og:title" content={metaTitle} />
  <meta property="og:description" content={metaDescription} />
  {#if page.data.meta_image}
    <meta property="og:image" content={page.data.meta_image} />
    <meta name="twitter:card" content="summary_large_image" />
  {/if}
</svelte:head>

<!-- Two layers, because two things can clear the scrim. The outer one carries
     the CSS timer for when script never arrives (app.css); the inner one is
     script's own fade. On one element they fight: a click during the fade makes
     Svelte reuse it, timer and part-cleared opacity included. From the first
     navigation on, the timer is off. -->
{#if isTransitioning}
  <div
    class="splash-scrim z-40 fixed w-screen h-screen top-0 left-0 pointer-events-none"
    style:animation={hasNavigated ? "none" : undefined}
  >
    <div class="bg-[#140F09] w-full h-full" out:fade={{ duration: reducedMotion ? 0 : 700 }}></div>
  </div>
{/if}

{#if isOverlayVisible}
  <div
    class="w-screen h-screen fixed bg-black flex flex-col items-center justify-center gap-12 z-30"
    transition:fly={{ y: "-100%" }}
  >
    {#each NAV_LINKS as item (item.href)}
      <a
        onclick={() => (isOverlayVisible = false)}
        href={item.href}
        class="text-white text-2xl nav-link hover:opacity-100 opacity-75"
      >
        {item.label}
      </a>
    {/each}

    <button
      class="absolute top-5 right-5 opacity-60 hover:opacity-100 transition-all z-40"
      onclick={() => (isOverlayVisible = false)}
      aria-label="close overlay"
    >
      <div in:fade={{ delay: 600 }} out:fade class="text-white">
        <img class="w-9" src={close} alt="close" />
      </div>
    </button>
  </div>
{/if}
<main>
  <div class="h-16 w-screen">
    <ContentWidth class="flex flex-row justify-between items-center h-full">
      <a href="/" class="hover:opacity-80 transition-all duration-500 bump">
        <img src={espadaLogo} alt="logo" class="h-10" />
      </a>
      <div class="flex flex-row">
        <div class="hidden lg:flex flex-row justify-between items-center gap-10">
          {#each NAV_LINKS as item (item.href)}
            <a class="nav-link hover:opacity-100 opacity-75" href={item.href}>{item.label}</a>
          {/each}
        </div>

        <button
          class="lg:hidden ml-6 opacity-60 hover:opacity-100 transition-all"
          onclick={() => (isOverlayVisible = true)}
        >
          {#if !isOverlayVisible}
            <img class="w-9" src={menu} alt="menu" />
          {/if}
        </button>
      </div>
    </ContentWidth>
  </div>
  {@render children?.()}
</main>

{#if data.isPreviewSession}
  <PrismicPreview {repositoryName} />
{/if}
