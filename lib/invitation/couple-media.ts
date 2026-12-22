import type { MediaItem } from "./types";

/**
 * Foto mempelai dari media berjenis `couple`: urutan unggahan menentukan
 * pria (slot 0) dan wanita (slot 1). Satu foto tidak pernah dipakai ganda —
 * slot wanita dibiarkan kosong sampai fotonya tersedia.
 */
export function couplePhotos(media: MediaItem[]): {
  groom: MediaItem | undefined;
  bride: MediaItem | undefined;
} {
  const usable = media.filter((item) => item.kind === "couple" && item.url);
  return { groom: usable[0], bride: usable[1] };
}
