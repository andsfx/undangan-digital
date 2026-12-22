/**
 * Template pesan WhatsApp per undangan. Nilai disimpan di
 * `invitation_settings.whatsapp_templates` berbentuk
 * `{ preset: "santai-teman", bodies: { ... } }` supaya ketiga nada bicara
 * tetap tersimpan saat pengantin berganti preset.
 */
export type WhatsappPresetKey = "formal-keluarga" | "santai-teman" | "rekan-kantor";

export interface WhatsappPreset {
  key: WhatsappPresetKey;
  label: string;
  hint: string;
  body: string;
}

export const WHATSAPP_MAX_LENGTH = 1000;

export const WHATSAPP_PRESETS: WhatsappPreset[] = [
  {
    key: "formal-keluarga",
    label: "Formal / Keluarga",
    hint: "Sapaan hormat untuk kerabat dan orang tua.",
    body:
      "Assalamualaikum {nama}, dengan hormat kami mengundang Anda ke {acara} dalam rangka pernikahan {mempelai}. Undangan berlaku untuk {kursi}. Detail acara dan konfirmasi kehadiran: {link}",
  },
  {
    key: "santai-teman",
    label: "Santai / Teman",
    hint: "Nada akrab untuk teman dan sahabat.",
    body:
      "Hai {nama}! Kami menikah dan pengen banget kamu ada di {acara}. Undangan lengkapnya ada di {link} ya. Sampai ketemu!",
  },
  {
    key: "rekan-kantor",
    label: "Rekan Kantor",
    hint: "Ringkas dan sopan untuk kolega.",
    body:
      "Selamat siang {nama}, kami mengundang Anda ke {acara} dalam rangka pernikahan {mempelai}. Undangan berlaku untuk {kursi}. Detail dan RSVP: {link}",
  },
];

export const DEFAULT_REMINDER_BODY =
  "Halo {nama}, terima kasih sudah membuka undangan pernikahan kami. Mohon kesediaannya mengonfirmasi kehadiran (RSVP) melalui tautan berikut agar kami bisa menyiapkan kursi dengan baik: {link}";

export interface WhatsappTemplates {
  preset: WhatsappPresetKey;
  bodies: Record<WhatsappPresetKey, string>;
  /** Template pengingat untuk tamu yang sudah membuka undangan tapi belum RSVP. */
  reminder: string;
}

export function isWhatsappPresetKey(value: string): value is WhatsappPresetKey {
  return WHATSAPP_PRESETS.some((preset) => preset.key === value);
}
export function presetForCategory(category: string, fallback: WhatsappPresetKey): WhatsappPresetKey {
  if (category === "keluarga") return "formal-keluarga";
  if (category === "teman") return "santai-teman";
  if (category === "kantor") return "rekan-kantor";
  return fallback;
}

export function defaultWhatsappTemplates(): WhatsappTemplates {
  return {
    preset: "formal-keluarga",
    bodies: Object.fromEntries(
      WHATSAPP_PRESETS.map((preset) => [preset.key, preset.body]),
    ) as Record<WhatsappPresetKey, string>,
    reminder: DEFAULT_REMINDER_BODY,
  };
}

export function defaultBody(preset: WhatsappPresetKey): string {
  return WHATSAPP_PRESETS.find((item) => item.key === preset)?.body ?? "";
}

/**
 * Baris DB bisa kosong, rusak, atau berisi bentuk lama. Setiap kolom yang tidak
 * valid jatuh ke nilai default, bukan melempar error ke halaman tamu.
 */
export function parseWhatsappTemplates(raw: unknown): WhatsappTemplates {
  const fallback = defaultWhatsappTemplates();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;

  const source = raw as { preset?: unknown; bodies?: unknown };
  const preset = typeof source.preset === "string" && isWhatsappPresetKey(source.preset)
    ? source.preset
    : fallback.preset;

  const bodies = { ...fallback.bodies };
  if (source.bodies && typeof source.bodies === "object" && !Array.isArray(source.bodies)) {
    for (const [key, value] of Object.entries(source.bodies as Record<string, unknown>)) {
      if (isWhatsappPresetKey(key) && typeof value === "string" && value.trim().length > 0) {
        bodies[key] = value.slice(0, WHATSAPP_MAX_LENGTH);
      }
    }
  }

  let reminder = fallback.reminder;
  if ("reminder" in source) {
    const value = source.reminder;
    if (typeof value === "string" && value.trim().length > 0) {
      reminder = value.slice(0, WHATSAPP_MAX_LENGTH);
    }
  }

  return { preset, bodies, reminder };
}

export type WhatsappValues = Partial<
  Record<"nama" | "mempelai" | "link" | "acara" | "kursi", string>
>;

/**
 * Ganti placeholder `{kunci}` yang nilainya tersedia; token lain dibiarkan apa
 * adanya supaya salah ketik terlihat, bukan hilang diam-diam.
 */
export function renderTemplate(template: string, values: WhatsappValues): string {
  return template.replace(/\{([a-z]+)\}/g, (token, key: string) => {
    const value = values[key as keyof WhatsappValues];
    return value === undefined ? token : value;
  });
}
