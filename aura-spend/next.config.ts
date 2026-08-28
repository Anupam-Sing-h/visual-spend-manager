import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";
import withSerwistInit from "@serwist/next";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
  openAnalyzer: false,
  analyzerMode: "static",
});

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  reloadOnOnline: true,
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // I05 — Static Export Mandate (Phase 1). Removed ONLY at Sprint 08.
  output: "export",
  devIndicators: false,
  experimental: {
    // A15 intent — barreled-package tree-shaking.
    optimizePackageImports: ["lucide-react", "date-fns", "motion"],
  },
};

// G3 decision (Sprint 01): root-domain CDN hosting → no basePath / assetPrefix.
export default withBundleAnalyzer(withSerwist(nextConfig));
