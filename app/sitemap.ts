import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined) ||
    "http://localhost:3000";

  // Hanya halaman landing yang masuk sitemap; halaman undangan tamu sengaja
  // bersifat privat dan diberi header X-Robots-Tag: noindex.
  return [
    {
      url: `${baseUrl.replace(/\/+$/, "")}/`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${baseUrl.replace(/\/+$/, "")}/privasi`,
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
}
