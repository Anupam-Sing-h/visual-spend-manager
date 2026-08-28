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

/**
 * Serwist Service Worker (Sprint 07 · TECH §9.2 · Invariants I08 / I24).
 * - Precaches complete __SW_MANIFEST build output (app shell + static chunks).
 * - skipWaiting: false (prompt-mode updates per I24).
 * - clientsClaim: true & navigationPreload: true for instant subsequent navigations.
 * - RSC Payload Cache (I08): NetworkFirst on empty-destination requests targeting
 *   /_next/data/, *.rsc, *.txt or ?_rsc query into 'next-rsc-payloads' (<=120 entries, 30 days).
 */
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ request, url }) => {
        const dest = request.destination;
        if (!dest || dest === ("" as RequestDestination)) {
          return (
            url.pathname.startsWith("/_next/data/") ||
            url.pathname.endsWith(".rsc") ||
            url.pathname.endsWith(".txt") ||
            url.searchParams.has("_rsc")
          );
        }
        return false;
      },
      handler: new NetworkFirst({
        cacheName: "next-rsc-payloads",
        plugins: [
          new ExpirationPlugin({
            maxEntries: 120,
            maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
            purgeOnQuotaError: true,
          }),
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
