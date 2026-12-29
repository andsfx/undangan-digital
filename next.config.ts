import type { NextConfig } from "next";

const BASE_CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "media-src 'self' blob: https://*.supabase.co",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
];

const CONTENT_SECURITY_POLICY = [
  ...BASE_CSP_DIRECTIVES,
  "frame-ancestors 'none'",
].join("; ");

const PREVIEW_CONTENT_SECURITY_POLICY = [
  ...BASE_CSP_DIRECTIVES,
  "frame-ancestors 'self'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const PREVIEW_FRAME_HEADERS = [
  { key: "Content-Security-Policy", value: PREVIEW_CONTENT_SECURITY_POLICY },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // Upload dibatasi 4 MB di action (Vercel Functions menolak body > ~4,5 MB
      // sebelum action berjalan). 5 MB memberi ruang untuk overhead multipart.
      bodySizeLimit: "5mb",
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: SECURITY_HEADERS,
      },
      {
        source: "/dashboard/:invitationId/preview",
        headers: PREVIEW_FRAME_HEADERS,
      },
    ];
  },
};

export default nextConfig;
