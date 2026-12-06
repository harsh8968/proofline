import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (Postgres-in-WASM) and QuickJS (code sandbox) load .wasm files at runtime; keep them out of the bundle.
  serverExternalPackages: ["@electric-sql/pglite", "quickjs-emscripten"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
