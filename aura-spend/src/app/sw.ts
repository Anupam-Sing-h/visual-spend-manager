/// <reference lib="webworker" />

import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { ExpirationPlugin, NetworkFirst, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const ROUTE_PRECACHE_ENTRIES: (PrecacheEntry | string)[] = [
  { url: "/", revision: "v4.0.0" },
  { url: "/categories", revision: "v4.0.0" },
  { url: "/ledger", revision: "v4.0.0" },
  { url: "/reports", revision: "v4.0.0" },
  { url: "/settings", revision: "v4.0.0" },
  { url: "/settings/backup", revision: "v4.0.0" },
  { url: "/settings/theme", revision: "v4.0.0" },
  { url: "/index.txt", revision: "v4.0.0" },
  { url: "/categories.txt", revision: "v4.0.0" },
  { url: "/ledger.txt", revision: "v4.0.0" },
  { url: "/reports.txt", revision: "v4.0.0" },
  { url: "/settings.txt", revision: "v4.0.0" },
  { url: "/settings/backup.txt", revision: "v4.0.0" },
  { url: "/settings/theme.txt", revision: "v4.0.0" },
  // NOTE (P1-11): splash PNGs (`public/splash/`) and manifest screenshots
  // (`public/screenshots/`) are deliberately NOT listed here. @serwist/next
  // already injects every file under `public/` into __SW_MANIFEST with a
  // content-hash revision (I20: splash images precached). Adding manual
  // entries for the same files throws `add-to-cache-list-conflicting-entries`
  // at worker evaluation (duplicate URL, differing revision) and kills the
  // service worker — reproduced via offline-resilience e2e.
];

/**
 * Serwist Service Worker (Sprint 07 · TECH §9.2 · Invariants I08 / I24).
 * - Precaches complete __SW_MANIFEST build output + app routes + RSC payloads.
 * - skipWaiting: false (prompt-mode updates per I24).
 * - clientsClaim: true & navigationPreload: true for instant subsequent navigations.
 * - RSC Payload Cache (I08): NetworkFirst on empty-destination requests targeting
 *   /_next/data/, *.rsc, *.txt or ?_rsc query into 'next-rsc-payloads' (<=120 entries, 30 days),
 *   with transparent fallback to precached routes when offline.
 * - Lie-fi guard (P1-11 follow-up): both NetworkFirst handlers carry a
 *   `networkTimeoutSeconds` so a trickling-but-not-dead connection (e.g.
 *   0.05 KB/s tunnel relay — document arrives, JS/CSS starve, `onLine`
 *   stays true) falls back to cache in seconds instead of hanging until
 *   the socket times out. Safe because every matched URL is immutable per
 *   deploy (hashed chunks, revision-pinned routes): cache === network.
 */
const serwist = new Serwist({
  precacheEntries: [
    ...(self.__SW_MANIFEST ?? []),
    ...ROUTE_PRECACHE_ENTRIES,
  ],
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  precacheOptions: {
    cleanupOutdatedCaches: true,
    navigateFallback: "/",
  },
  runtimeCaching: [
    {
      matcher: ({ request, url }) => {
        return (
          url.origin === self.location.origin &&
          (request.mode === "navigate" ||
            url.pathname.startsWith("/_next/data/") ||
            url.pathname.endsWith(".rsc") ||
            url.pathname.endsWith(".txt") ||
            url.pathname.endsWith(".html") ||
            url.searchParams.has("_rsc"))
        );
      },
      handler: new NetworkFirst({
        cacheName: "next-rsc-payloads",
        // Lie-fi guard: bound the document wait at 8 s, then serve cache.
        networkTimeoutSeconds: 8,
        plugins: [
          new ExpirationPlugin({
            maxEntries: 120,
            maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
            purgeOnQuotaError: true,
          }),
          {
            cachedResponseWillBeUsed: async ({ request, cachedResponse }) => {
              if (cachedResponse) return cachedResponse;
              const precached = await serwist.matchPrecache(request);
              if (precached) return precached;
              // Fallback to route URL variants
              const url = new URL(request.url);
              const path = url.pathname;
              if (path.endsWith(".txt")) {
                const candidates = [
                  path.replace(/\.txt$/, "/index.txt"),
                  path.replace(/\.txt$/, "/index.html"),
                  path.replace(/\.txt$/, ".html"),
                  path.replace(/\.txt$/, "/"),
                  path.replace(/\.txt$/, ""),
                ];
                for (const candidate of candidates) {
                  const match = await serwist.matchPrecache(candidate);
                  if (match) return match;
                }
              }
              const routeCandidates = [
                path,
                path.endsWith(".html") ? path : `${path}.html`,
                path.endsWith("/") ? path.slice(0, -1) : `${path}/`,
                path.endsWith("/") ? `${path}index.html` : `${path}/index.html`,
              ];
              for (const candidate of routeCandidates) {
                const match = await serwist.matchPrecache(candidate);
                if (match) return match;
              }
              return undefined;
            },
          },
        ],
      }),
    },
    {
      matcher: ({ url }) => {
        return url.origin === self.location.origin && url.pathname.startsWith("/_next/static/");
      },
      handler: new NetworkFirst({
        cacheName: "next-static-js-assets",
        // Lie-fi guard: hashed chunks are immutable, so a 5 s race to cache
        // is always correct and unblocks paint/CSS on trickling networks.
        networkTimeoutSeconds: 5,
        plugins: [
          new ExpirationPlugin({
            maxEntries: 120,
            maxAgeSeconds: 30 * 24 * 60 * 60,
          }),
          {
            cachedResponseWillBeUsed: async ({ request, cachedResponse }) => {
              if (cachedResponse) return cachedResponse;
              return await serwist.matchPrecache(request);
            },
          },
        ],
      }),
    },
    ...defaultCache,
  ],
});

// Prompt-mode update flow: manual SKIP_WAITING dispatch on user consent (I24)
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

serwist.addEventListeners();
