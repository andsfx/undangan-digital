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
  privasi: true,
  _next: true,
};

/**
 * Slug untuk undangan duplikat: `<slug>-copy`, `<slug>-copy-2`, dan seterusnya.
 * Slug sumber dipangkas supaya hasil akhir tetap ≤ 60 karakter.
 */
export function duplicateSlug(base: string, attempt: number): string {
  const suffix = attempt <= 1 ? "-copy" : `-copy-${attempt}`;
  const room = 60 - suffix.length;
  const stem = base
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .slice(0, Math.max(room, 3))
    .replace(/^-+|-+$/g, "");
  return `${stem || "undangan"}${suffix}`;
}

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