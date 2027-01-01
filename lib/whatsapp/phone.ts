/** Identitas tujuan pilot: seluler Indonesia, tanpa menebak atau memperbaiki negara. */
export function normalizeWhatsappPhone(value: string): string | null {
  const cleaned = value.replace(/[\s\-().\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, "");
  let phone: string;
  if (/^08[0-9]+$/.test(cleaned)) phone = `62${cleaned.slice(1)}`;
  else if (/^\+?628[0-9]+$/.test(cleaned)) phone = cleaned.replace(/^\+/, "");
  else return null;
  return /^628[0-9]{6,12}$/.test(phone) ? phone : null;
}

export const WHATSAPP_PHONE_ERROR =
  "Gunakan nomor seluler Indonesia: 08..., 628..., atau +628... (9–15 digit setelah dinormalisasi).";
