/**
 * Status pengiriman tamu yang boleh dinaikkan menjadi `dibuka` saat undangan
 * pertama kali dibuka. `dibuka` tidak diturunkan.
 */
export const OPENABLE_DELIVERY_STATUSES = ["belum_dikirim", "terkirim"] as const;

/**
 * Status kirim setelah tombol "Tandai terkirim": `dibuka` tidak pernah
 * diturunkan menjadi `terkirim`, dan status selain itu naik ke `terkirim`.
 */
export function nextDeliveryAfterMark(delivery: string): "dibuka" | "terkirim" {
  return delivery === "dibuka" ? "dibuka" : "terkirim";
}
