export const MAX_QRIS_BYTES = 2 * 1024 * 1024;

export function qrisExtensionForMime(mime: string): "jpg" | "png" | "webp" | null {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return null;
  }
}

const QRIS_PATH_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/qris\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)(?![\s\S])/;

export function isInvitationQrisPath(path: string | null, invitationId: string): path is string {
  return path !== null && path.startsWith(`${invitationId.toLowerCase()}/qris/`) && QRIS_PATH_PATTERN.test(path);
}

export function qrisFileError(file: { size: number; type: string }): string | null {
  if (file.size === 0) return "Pilih gambar QRIS terlebih dahulu.";
  if (file.size > MAX_QRIS_BYTES) return "Ukuran gambar QRIS maksimal 2 MB.";
  if (!qrisExtensionForMime(file.type)) return "Gambar QRIS harus JPG, PNG, atau WebP.";
  return null;
}
