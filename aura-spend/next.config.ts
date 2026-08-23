import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
  openAnalyzer: false,
  // Static reports land in .next/analyze/ — uploaded as CI artifacts (T07).
  analyzerMode: "static",
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // I05 — Static Export Mandate (Phase 1). Removed ONLY at Sprint 08.
  output: "export",
  experimental: {
    // A15 intent — barreled-package tree-shaking. TECH §9.1 shows this
    // top-level ("stable since Next 15"), but next@15.5 only accepts it
    // under experimental; deviation logged in the sprint report.
    optimizePackageImports: ["lucide-react", "date-fns", "motion"],
  },
};

// G3 decision (Sprint 01): root-domain CDN hosting → no basePath / assetPrefix.
export default withBundleAnalyzer(nextConfig);
