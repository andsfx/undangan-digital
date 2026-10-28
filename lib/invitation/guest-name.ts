/**
 * Label gelar tamu — dipisah dari `types.ts` supaya komponen client bisa
 * memakainya tanpa ikut membundel zod dan skema desain.
 */
export type GuestTitle =
  | "bapak"
  | "ibu"
  | "sdr"
  | "saudara"
  | "keluarga"
  | "tanpa_gelar";

export const GUEST_TITLE_LABEL: Record<GuestTitle, string> = {
  bapak: "Bapak",
  ibu: "Ibu",
  sdr: "Sdr.",
  saudara: "Saudara",
  keluarga: "Keluarga",
  tanpa_gelar: "",
};

export function guestDisplayName(title: string, name: string): string {
  const label = GUEST_TITLE_LABEL[title as GuestTitle] ?? "";
  return label ? `${label} ${name}` : name;
}