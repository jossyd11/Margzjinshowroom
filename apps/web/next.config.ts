import type { NextConfig } from "next";
import path from "node:path";

const isNetlify = process.env.NETLIFY === "true";

const config: NextConfig = {
  transpilePackages: ["@margzjin/shared", "@margzjin/core"],
  /**
   * sharp and gltf-validator use native addons; mark them external so Next.js
   * doesn't try to bundle them. On Netlify they're installed at build time and
   * available at runtime in the same Node environment.
   * firebase-admin uses dynamic requires that break when bundled.
   */
  serverExternalPackages: ["firebase-admin", "sharp", "gltf-validator"],
  outputFileTracingRoot: path.join(__dirname, "../.."),
  poweredByHeader: false,
  // Netlify's @netlify/plugin-nextjs handles output; don't set output:"standalone" here.
  ...(isNetlify ? {} : {}),
  images: {
    formats: ["image/avif", "image/webp"],
    // Allow Netlify's image CDN domain in addition to self-hosted.
    remotePatterns: isNetlify
      ? [{ protocol: "https", hostname: "**.netlify.app" }, { protocol: "https", hostname: "**.netlify.com" }]
      : [],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default config;
