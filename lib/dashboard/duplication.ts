import { randomUUID } from "node:crypto";
import { isInvitationQrisPath } from "../invitation/qris";

export interface DuplicationSnapshot {
  invitation: { cover_photo_path: string | null };
  settings: { music_track_path: string | null };
  media: { storage_path: string }[];
  gifts: { qris_path: string | null }[];
}

export type AssetCopies = Record<string, Record<string, string>>;

/** Satu objek yang dipakai beberapa baris cukup disalin satu kali. */
export function planInvitationAssetCopies(
  snapshot: DuplicationSnapshot,
  sourceId: string,
  targetId: string,
): AssetCopies {
  const sourcePrefix = sourceId.toLowerCase();
  const targetPrefix = targetId.toLowerCase();
  const copies: AssetCopies = { covers: {}, "invitation-media": {} };
  function add(bucket: string, path: string | null) {
    if (path === null) return;
    const parts = path.split("/");
    if (parts[0].toLowerCase() !== sourcePrefix || parts.length < 2 || parts.some((part) => !part || part === "." || part === "..")) {
      throw new Error("Path aset undangan sumber tidak valid.");
    }
    if (Object.hasOwn(copies[bucket], path)) return;
    const filename = parts.pop()!;
    const extension = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")) : "";
    copies[bucket][path] = `${targetPrefix}/${[...parts.slice(1), `${randomUUID()}${extension}`].join("/")}`;
  }
  add("covers", snapshot.invitation.cover_photo_path);
  add("invitation-media", snapshot.settings.music_track_path);
  for (const row of snapshot.media) add("invitation-media", row.storage_path);
  for (const row of snapshot.gifts) {
    if (row.qris_path !== null && !isInvitationQrisPath(row.qris_path, sourceId)) {
      throw new Error("Path QRIS undangan sumber tidak valid.");
    }
    add("invitation-media", row.qris_path);
  }
  return copies;
}
