import type { MetadataRoute } from "next";

export const dynamic = "force-static";

/**
 * Web App Manifest (Sprint 07 · TECH §9.3 · PRD Capability Matrix).
 * Defines standalone installability, branding tokens, and maskable/any icon sets.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AuraSpend — Visual Spend Manager",
    short_name: "AuraSpend",
    description:
      "Calendar-centric personal expense management & tactile financial health PWA. 100% offline-first.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0F1412",
    theme_color: "#007AFF",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    categories: ["finance", "productivity", "utilities"],
    shortcuts: [
      {
        name: "Quick Log Expense",
        short_name: "Quick Log",
        description: "Open 2-tap quick logging keypad",
        url: "/?action=quicklog",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Master Ledger",
        short_name: "Ledger",
        description: "View searchable transaction ledger",
        url: "/ledger",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Reports & Trends",
        short_name: "Reports",
        description: "View spending overview and analytics",
        url: "/reports",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
