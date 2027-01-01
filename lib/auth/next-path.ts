/**
 * Tujuan redirect setelah login hanya boleh path internal.
 *
 * Tanpa cek ini `?next=https://jahat.example` (atau `//jahat.example`) membuat
 * halaman login jadi open redirect.
 */
export function safeNextPath(
  value: FormDataEntryValue | string | null | undefined,
  fallback = "/dashboard",
): string {
  if (typeof value !== "string") return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;

  // Parsing URL menormalkan backslash dan segmen path. Cek tujuan yang benar-
  // benar akan dipakai callback, lalu kembalikan hanya path internal kanonis.
  const origin = "https://internal.invalid";
  try {
    const destination = new URL(value, origin);
    if (destination.origin !== origin) return fallback;
    // Normalisasi /folder/..//host dapat menghasilkan pathname //host yang
    // akan ditafsirkan sebagai origin lain ketika callback mem-parsing ulang.
    if (destination.pathname.startsWith("//")) return fallback;
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return fallback;
  }
}
