/**
 * Helper murni untuk panel dashboard Fase 2: format ukuran berkas, validasi
 * filter `?kind=` di Galeri, dan field hadiah per jenis. Tanpa dependensi
 * React/DOM agar dipakai server action, komponen client, dan unit test.
 */

/** Ukuran berkas dalam B/KB/MB; nilai tidak valid ditampilkan sebagai "—". */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  // Satu desimal sampai 99, bulat di atasnya supaya lebar teks tetap ringkas.
  const format = (value: number) =>
    value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, "");
  return kb < 1024 ? `${format(kb)} KB` : `${format(kb / 1024)} MB`;
}

export const MEDIA_KIND_FILTERS = [
  { value: "all", label: "Semua" },
  { value: "gallery", label: "Galeri" },
  { value: "couple", label: "Mempelai" },
  { value: "story", label: "Cerita" },
] as const;

export type MediaKindFilter = (typeof MEDIA_KIND_FILTERS)[number]["value"];

const MEDIA_KIND_FILTER_VALUES: Record<string, true> = Object.fromEntries(
  MEDIA_KIND_FILTERS.map((option) => [option.value, true]),
);

/** `?kind=` hanya diterima bila cocok dengan filter yang ada; selain itu "all". */
export function parseMediaKindFilter(
  value: string | string[] | undefined | null,
): MediaKindFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && MEDIA_KIND_FILTER_VALUES[raw] === true ? (raw as MediaKindFilter) : "all";
}

export const GIFT_KIND_OPTIONS = [
  { value: "bank", label: "Bank" },
  { value: "ewallet", label: "E-wallet" },
  { value: "alamat", label: "Alamat" },
] as const;

export type GiftKind = (typeof GIFT_KIND_OPTIONS)[number]["value"];

export function normalizeGiftKind(value: string | null | undefined): GiftKind {
  return value === "ewallet" || value === "alamat" ? value : "bank";
}

export interface GiftKindFields {
  /** Nomor rekening/e-wallet dan atas nama hanya bermakna untuk bank/e-wallet. */
  showAccount: boolean;
  /** Alamat hanya bermakna untuk hadiah kirim barang. */
  showAddress: boolean;
  providerLabel: string;
  providerHint: string;
}

export function giftKindFields(kind: string): GiftKindFields {
  if (kind === "alamat") {
    return {
      showAccount: false,
      showAddress: true,
      providerLabel: "Nama penerima / lokasi",
      providerHint: "Contoh: “Rumah mempelai wanita”. Maksimal 120 karakter.",
    };
  }
  return {
    showAccount: true,
    showAddress: false,
    providerLabel: "Nama bank / e-wallet",
    providerHint: "Contoh: BCA atau GoPay. Maksimal 120 karakter.",
  };
}

/** Hadiah alamat tidak punya QRIS: hanya rekening/e-wallet yang bisa dipindai. */
export function supportsQris(kind: string): boolean {
  return normalizeGiftKind(kind) !== "alamat";
}
