/**
 * Kontak dukungan opsional untuk halaman publik dan dashboard.
 *
 * Owner cukup mengisi `NEXT_PUBLIC_CONTACT_EMAIL` dan/atau
 * `NEXT_PUBLIC_CONTACT_WHATSAPP` di environment Vercel. Nilai berprefix
 * `NEXT_PUBLIC_` di-inline saat build, jadi redeploy setelah mengubahnya.
 */
export const CONTACT_EMAIL = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "").trim();
export const CONTACT_WHATSAPP = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "").trim();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function contactEmailHref(): string | null {
  return EMAIL_PATTERN.test(CONTACT_EMAIL) ? `mailto:${CONTACT_EMAIL}` : null;
}

/** Terima format lokal (0812…) maupun internasional (+62 812…). */
export function contactWhatsappHref(): string | null {
  let digits = CONTACT_WHATSAPP.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}
