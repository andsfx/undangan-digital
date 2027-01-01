const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Path Storage kanonis, tanpa encoding atau segmen yang dapat dinormalisasi. */
export function isInvitationMediaPath(path: string | null, invitationId: string): path is string {
  if (path === null || /[^A-Za-z0-9._/-]/.test(path)) return false;
  const parts = path.split("/");
  return parts.length >= 2
    && UUID_PATTERN.test(parts[0])
    && parts[0] === invitationId.toLowerCase()
    && parts.every((part) => part !== "" && part !== "." && part !== "..");
}

export function isInvitationMusicPath(path: string | null, invitationId: string): path is string {
  return isInvitationMediaPath(path, invitationId)
    && path.split("/").length === 3
    && path.split("/")[1] === "music";
}
