/**
 * Util tamu yang dipakai server action DAN komponen client (WhatsApp helper),
 * jadi tidak boleh mengimpor apa pun yang server-only.
 */
import { GUEST_TITLE_LABEL, type GuestTitle } from "@/lib/invitation/guest-name";

export const GUEST_TITLES: { value: GuestTitle; label: string }[] = [
  { value: "tanpa_gelar", label: "Tanpa gelar" },
  { value: "bapak", label: GUEST_TITLE_LABEL.bapak },
  { value: "ibu", label: GUEST_TITLE_LABEL.ibu },
  { value: "sdr", label: GUEST_TITLE_LABEL.sdr },
  { value: "saudara", label: GUEST_TITLE_LABEL.saudara },
  { value: "keluarga", label: GUEST_TITLE_LABEL.keluarga },
];

export const GUEST_TITLE_VALUES: Record<string, true> = {
  bapak: true,
  ibu: true,
  sdr: true,
  saudara: true,
  keluarga: true,
  tanpa_gelar: true,
};

export const GUEST_CATEGORIES: { value: string; label: string }[] = [
  { value: "keluarga", label: "Keluarga" },
  { value: "kantor", label: "Kantor" },
  { value: "teman", label: "Teman" },
  { value: "tetangga", label: "Tetangga" },
  { value: "vip", label: "VIP" },
  { value: "lainnya", label: "Lainnya" },
];

export const GUEST_CATEGORY_VALUES: Record<string, true> = {
  keluarga: true,
  kantor: true,
  teman: true,
  tetangga: true,
  vip: true,
  lainnya: true,
};

export const DELIVERY_LABELS: Record<string, string> = {
  belum_dikirim: "Belum dikirim",
  terkirim: "Terkirim",
  dibuka: "Dibuka",
};

export type GuestFilterValue =
  | "semua"
  | "belum_dikirim"
  | "terkirim"
  | "dibuka"
  | "belum_rsvp"
  | "opened_no_rsvp";

export const GUEST_FILTERS: { value: GuestFilterValue; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "belum_dikirim", label: "Belum dikirim" },
  { value: "terkirim", label: "Terkirim" },
  { value: "dibuka", label: "Dibuka" },
  { value: "belum_rsvp", label: "Belum RSVP" },
  { value: "opened_no_rsvp", label: "Sudah buka, belum RSVP" },
];

export function isGuestFilter(value: string | undefined): value is GuestFilterValue {
  return GUEST_FILTERS.some((filter) => filter.value === value);
}

export interface GuestFilterSubject {
  delivery: string;
  first_opened_at: string | null;
  hasRsvp: boolean;
}

/** Filter daftar tamu berbasis data yang sudah dimuat (tanpa query kedua). */
export function matchesGuestFilter(
  guest: GuestFilterSubject,
  filter: GuestFilterValue,
): boolean {
  if (filter === "belum_dikirim") return guest.delivery === "belum_dikirim";
  if (filter === "terkirim") return guest.delivery === "terkirim";
  if (filter === "dibuka") return guest.first_opened_at !== null;
  if (filter === "belum_rsvp") return !guest.hasRsvp;
  if (filter === "opened_no_rsvp") return guest.first_opened_at !== null && !guest.hasRsvp;
  return true;
}

/**
 * "Tamu Uji" → "tamu-uji". Diakritik dibuang (NFKD + buang mark), fallback
 * "tamu" bila nama tidak menghasilkan karakter yang bisa dipakai.
 */
export function slugifyGuestName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "tamu";
}

/**
 * Nomor WhatsApp → format internasional tanpa `+`: `6281234567890`.
 * Hanya menerima input yang diawali `+62`, `62`, atau `08`; selain itu null.
 */
export function normalizeWhatsAppPhone(raw: string): string | null {
  const compact = raw.replace(/[\s\-().]/g, "");
  let normalized: string;

  if (compact.startsWith("+62")) {
    normalized = compact.slice(1);
  } else if (compact.startsWith("62")) {
    normalized = compact;
  } else if (compact.startsWith("08")) {
    normalized = `62${compact.slice(1)}`;
  } else {
    return null;
  }

  if (!/^\d+$/.test(normalized)) return null;
  if (normalized.length < 9 || normalized.length > 15) return null;
  return normalized;
}
