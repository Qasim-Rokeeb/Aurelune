import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The only external origin the browser talks to is the Soroban RPC (reads and transaction submit).
const rpcOrigin = new URL(process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org").origin;

// Static CSP. Nonces would force dynamic rendering and are incompatible with Cache Components, and
// Next injects inline bootstrap scripts, so script-src keeps 'unsafe-inline'. Everything else is locked:
// no plugins, no framing, no foreign form posts, and network calls only to this site and the RPC.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${rpcOrigin}${isDev ? " ws://localhost:* http://localhost:*" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Skipped in dev and for local production runs over plain http (CSP_NO_UPGRADE=1).
  ...(isDev || process.env.CSP_NO_UPGRADE ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Ignored over plain http (local dev); browsers honour it on https only.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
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
