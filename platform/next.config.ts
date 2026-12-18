import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The repo root has the package's own lockfile; this app is its own root.
  turbopack: { root: process.cwd() },
  // The package ships TypeScript-compiled ESM with a separate overlay chunk.
  transpilePackages: ["@mrzen/precap"],
  // Loaded from node_modules at runtime (WASM for local PGlite).
  serverExternalPackages: ["@electric-sql/pglite"],
  async headers() {
    return [
      {
        // The loader is tiny and versioned by deploy; let browsers and the CDN
        // keep it briefly so a fix reaches every site within minutes.
        source: "/precap.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=300, s-maxage=300, stale-while-revalidate=86400" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
  },
};

export default nextConfig;
