/** Label & batas vendor yang dipakai server action dan komponen client. */

/**
 * Mode pratinjau: halaman vendor hanya menampilkan katalog read-only dan semua
 * server action tulis ditolak. Ubah ke `false` saat pengelolaan vendor diaktifkan.
 */
export const VENDORS_PREVIEW_ONLY = true;

export const VENDOR_PREVIEW_MESSAGE =
  "Database vendor masih dalam pengembangan. Pengelolaan vendor akan tersedia nanti.";

export const VENDOR_CATEGORIES = [
  { value: "dekorasi", label: "Dekorasi" },
  { value: "dokumentasi", label: "Dokumentasi" },
  { value: "catering", label: "Catering" },
  { value: "makeup", label: "Makeup" },
  { value: "venue", label: "Venue" },
  { value: "lainnya", label: "Lainnya" },
];

export const VENDOR_CATEGORY_VALUES: Record<string, true> = {
  dekorasi: true,
  dokumentasi: true,
  catering: true,
  makeup: true,
  venue: true,
  lainnya: true,
};

export const VENDOR_STATUSES = [
  { value: "baru", label: "Baru" },
  { value: "dihubungi", label: "Dihubungi" },
  { value: "follow_up", label: "Follow up" },
  { value: "deal", label: "Deal" },
  { value: "ditolak", label: "Ditolak" },
];

export const VENDOR_STATUS_VALUES: Record<string, true> = {
  baru: true,
  dihubungi: true,
  follow_up: true,
  deal: true,
  ditolak: true,
};

export const VENDOR_CONTACT_CHANNELS = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "telepon", label: "Telepon" },
  { value: "email", label: "Email" },
  { value: "instagram", label: "Instagram" },
  { value: "lainnya", label: "Lainnya" },
];

export const VENDOR_CHANNEL_VALUES: Record<string, true> = {
  whatsapp: true,
  telepon: true,
  email: true,
  instagram: true,
  lainnya: true,
};

export const VENDOR_PAGE_SIZE = 50;