/**
 * Alamat publik situs untuk tautan tamu dan undangan tim. Dipakai halaman
 * server dashboard agar semua tab memakai origin yang sama.
 */
export function getDashboardBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  );
}
