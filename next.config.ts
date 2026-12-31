import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Collects only the files that running needs. Vercel has its own way.
  output: process.env.BUILD_FOR_DOCKER ? "standalone" : undefined,
  // Next.js would make smaller copies of any picture and keep them for hours,
  // also after a share link was turned off. Off here, and on Vercel's own copy.
  images: { unoptimized: true, localPatterns: [] },
  experimental: {
    // In Docker the app cannot change its own files, so it keeps pages in memory.
    isrFlushToDisk: !process.env.BUILD_FOR_DOCKER,
    // Room for the largest cookbook file, MAX_FILE_BYTES, and the form around it
    serverActions: { bodySizeLimit: 4_100_000 },
  },
  rewrites: async () => [
    // Browsers ask for this when a page has not named its icon yet.
    { source: "/favicon.ico", destination: "/icon.svg" },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // No other site may load anything from here or keep a hold on its window.
        { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
        },
        // The secret in an invitation or reset link stays on this site.
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Strict-Transport-Security", value: "max-age=63072000" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
    {
      // A worker follows its own policy. These read files that anyone could
      // have made, so they reach nothing but their own parts. Only they may
      // run WebAssembly, and pages may not.
      source: "/libraries/:path*",
      headers: [
        {
          key: "Content-Security-Policy",
          value:
            "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
        },
      ],
    },
  ],
};

export default config;
