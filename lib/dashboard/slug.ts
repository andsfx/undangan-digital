/**
 * Slug undangan menjadi URL publik `/<slug>`, jadi harus bentrok dengan route
 * aplikasi maupun aset.
 */
const SLUG_PATTERN = /^[a-z0-9-]{3,60}$/;

export const RESERVED_SLUGS: Record<string, true> = {
  dashboard: true,
  login: true,
  register: true,
  "reset-password": true,
  "update-password": true,
  preview: true,
  auth: true,
  api: true,
  demo: true,
  admin: true,
  undangan: true,
  _next: true,
};

/** Pesan kesalahan untuk form, atau null bila slug valid. */
export function validateSlug(slug: string): string | null {
  if (!SLUG_PATTERN.test(slug)) {
    return "Slug 3–60 karakter, hanya huruf kecil, angka, dan tanda hubung.";
  }
  if (slug.startsWith("-") || slug.endsWith("-")) {
    return "Slug tidak boleh diawali atau diakhiri tanda hubung.";
  }
  if (RESERVED_SLUGS[slug] === true) {
    return "Slug ini dipakai halaman aplikasi. Pilih yang lain.";
  }
  return null;
}