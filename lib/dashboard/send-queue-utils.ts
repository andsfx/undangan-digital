/**
 * Util murni untuk Mode Sebar Cepat. Tamu aktif dipilih dari antrean eligible
 * dengan mengecualikan `localSent` dan `skippedIds`, bukan dari indeks yang
 * bergeser saat prop `guests` menyusut setelah `router.refresh()`.
 */
import { normalizeWhatsAppPhone } from "@/lib/dashboard/guest-utils";

export interface SendQueueGuest {
  id: string;
  phone: string | null;
  delivery: string;
}

export interface SendQueueState {
  localSent: Set<string>;
  skippedIds: Set<string>;
}

/** Tamu yang berhak masuk antrean: belum dikirim dan punya nomor WhatsApp valid. */
export function isQueueEligible(guest: SendQueueGuest): boolean {
  return (
    guest.delivery === "belum_dikirim" &&
    normalizeWhatsAppPhone(guest.phone ?? "") !== null
  );
}

export function selectActiveGuest<T extends SendQueueGuest>(
  guests: T[],
  { localSent, skippedIds }: SendQueueState,
): T | null {
  for (const guest of guests) {
    if (!isQueueEligible(guest)) continue;
    if (localSent.has(guest.id) || skippedIds.has(guest.id)) continue;
    return guest;
  }
  return null;
}

/** Sisa antrean: tamu eligible yang belum dikirim lokal maupun dilewati. */
export function countRemaining<T extends SendQueueGuest>(
  guests: T[],
  { localSent, skippedIds }: SendQueueState,
): number {
  let count = 0;
  for (const guest of guests) {
    if (!isQueueEligible(guest)) continue;
    if (localSent.has(guest.id) || skippedIds.has(guest.id)) continue;
    count += 1;
  }
  return count;
}

/**
 * Total tamu berstatus terkirim/dibuka tanpa hitung ganda: tamu yang sudah
 * berubah status di server dihitung sekali, dan tamu yang baru ditandai lokal
 * (`localSent`) ikut dihitung bila prop belum menyusul.
 */
export function countSent<T extends SendQueueGuest>(
  guests: T[],
  localSent: Set<string>,
): number {
  let count = 0;
  for (const guest of guests) {
    if (normalizeWhatsAppPhone(guest.phone ?? "") === null) continue;
    if (guest.delivery !== "belum_dikirim" || localSent.has(guest.id)) count += 1;
  }
  return count;
}
