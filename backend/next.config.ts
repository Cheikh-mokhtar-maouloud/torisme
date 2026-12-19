import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// Browser protections for the dashboard pages and API responses
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" }, // no clickjacking of the dashboard in an iframe
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' https: data:",
      "connect-src 'self'",
      "font-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; "),
  },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  // Mongoose must run on the Node.js server runtime, never bundled for the edge
  serverExternalPackages: ["mongoose"],
  poweredByHeader: false,
  async headers() {
    // The dashboard (/admin) gets a stricter, per-request nonce CSP from src/proxy.ts
    return [
      { source: "/:path*", headers: securityHeaders.filter((h) => h.key !== "Content-Security-Policy") },
      { source: "/((?!admin).*)", headers: securityHeaders.filter((h) => h.key === "Content-Security-Policy") },
    ];
  },
};

export default nextConfig;
