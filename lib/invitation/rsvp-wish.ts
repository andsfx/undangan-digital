/**
 * Aturan integrasi pesan RSVP → dinding ucapan.
 *
 * Ucapan publik sering dipakai untuk spam, jadi pesan dari RSVP mengikuti
 * validasi URL yang sama dengan `/api/wishes`. Ucapan baru selalu berstatus
 * `pending` agar tetap melewati moderasi pasangan.
 */
export const WISH_URL_PATTERN = /(https?:\/\/|www\.|wa\.me\/|t\.me\/)/i;

export interface RsvpWishInput {
  shareAsWish: boolean;
  allowGuestMessage: boolean;
  message: string;
}

export type RsvpWishDecision =
  | { action: "none" }
  | { action: "create"; status: "pending" }
  | { action: "reject"; code: "url" | "closed" };

export function decideRsvpWish(input: RsvpWishInput): RsvpWishDecision {
  if (!input.shareAsWish) return { action: "none" };
  if (!input.allowGuestMessage) return { action: "reject", code: "closed" };
  if (input.message.trim().length === 0) return { action: "none" };
  if (WISH_URL_PATTERN.test(input.message)) return { action: "reject", code: "url" };
  return { action: "create", status: "pending" };
}
