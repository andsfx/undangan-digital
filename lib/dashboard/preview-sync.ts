/**
 * Event klien ringan untuk menyegarkan iframe Mini Preview di dashboard
 * segera setelah mutasi (simpan editor, tema, acara, galeri, hadiah, ucapan)
 * berhasil disimpan.
 */
export const PREVIEW_REFRESH_EVENT = "vowed:preview-refresh";

export function notifyPreviewRefresh(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PREVIEW_REFRESH_EVENT));
}
