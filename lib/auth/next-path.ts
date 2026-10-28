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
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
