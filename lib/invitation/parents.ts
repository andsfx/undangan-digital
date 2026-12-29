export interface ParentNames {
  father: string;
  mother: string;
}

const WRAPPER_PREFIX =
  /^(?:keluarga\s+(?:besar\s+)?|(?:putra|putri)(?:\s+\S+){0,2}\s+dari\s+)/i;

const FATHER_HONORIFIC = /^(?:bapak|bpk\.?|bp\.?|tn\.?)\s+/i;
const FATHER_ONLY = /^(?:bapak|bpk\.?|bp\.?|tn\.?)$/i;
const DECEASED_FATHER_HONORIFIC =
  /^((?:\(?\s*alm\.?\s*\)?|almarhum)\s+)(?:bapak|bpk\.?|bp\.?|tn\.?)\s+/i;

const MOTHER_HONORIFIC = /^(?:ibu|ny\.?)\s+/i;
const MOTHER_ONLY = /^(?:ibu|ny\.?)$/i;
const DECEASED_MOTHER_HONORIFIC =
  /^((?:\(?\s*almh\.?\s*\)?|almarhumah)\s+)(?:ibu|ny\.?)\s+/i;

const FATHER_SEGMENT =
  /^(?:(?:(?:\(?\s*alm\.?\s*\)?|almarhum)\s+)?(?:bapak|bpk\.?|bp\.?|tn\.?)(?:\s+|$)|(?:\(?\s*alm\.?\s*\)?|almarhum)\s+)/i;
const MOTHER_SEGMENT =
  /^(?:(?:(?:\(?\s*almh\.?\s*\)?|almarhumah)\s+)?(?:ibu|ny\.?)(?:\s+|$)|(?:\(?\s*almh\.?\s*\)?|almarhumah)\s+)/i;

function collapseSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function stripParentWrapper(raw: string): string {
  let current = raw.trim();
  for (let i = 0; i < 3; i += 1) {
    const next = current.replace(WRAPPER_PREFIX, "").trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

/**
 * Membersihkan awalan "Bapak"/"Ibu" berlebih agar input dashboard tidak
 * menghasilkan "Bapak Bapak ..." saat digabung untuk tampilan undangan.
 */
export function normalizeParentName(raw: string, role: "father" | "mother"): string {
  let current = collapseSpaces(stripParentWrapper(raw));
  if (!current) return "";

  const honorific = role === "father" ? FATHER_HONORIFIC : MOTHER_HONORIFIC;
  const onlyHonorific = role === "father" ? FATHER_ONLY : MOTHER_ONLY;
  const deceasedHonorific =
    role === "father" ? DECEASED_FATHER_HONORIFIC : DECEASED_MOTHER_HONORIFIC;

  for (let i = 0; i < 3; i += 1) {
    const next = current.replace(deceasedHonorific, "$1").replace(honorific, "").trim();
    if (next === current) break;
    current = next;
  }

  if (onlyHonorific.test(current)) return "";
  return current;
}

export function parseParents(raw: string | null | undefined): ParentNames {
  const cleaned = stripParentWrapper(raw ?? "");
  if (!cleaned) return { father: "", mother: "" };

  const segments = cleaned
    .split(/\s*(?:&|\bdan\b|\r?\n)\s*/i)
    .map((part) => collapseSpaces(part))
    .filter(Boolean);

  if (segments.length === 0) return { father: "", mother: "" };

  let father = "";
  let mother = "";
  const unassigned: string[] = [];

  for (const segment of segments) {
    if (MOTHER_SEGMENT.test(segment)) {
      if (!mother) mother = normalizeParentName(segment, "mother");
    } else if (FATHER_SEGMENT.test(segment)) {
      if (!father) father = normalizeParentName(segment, "father");
    } else {
      unassigned.push(segment);
    }
  }

  for (const segment of unassigned) {
    if (!father) {
      father = normalizeParentName(segment, "father");
    } else if (!mother) {
      mother = normalizeParentName(segment, "mother");
    }
  }

  return { father, mother };
}

export function formatParents(parents: ParentNames): string | null {
  const father = normalizeParentName(parents.father, "father");
  const mother = normalizeParentName(parents.mother, "mother");

  if (father && mother) return `Bapak ${father} & Ibu ${mother}`;
  if (father) return `Bapak ${father}`;
  if (mother) return `Ibu ${mother}`;
  return null;
}

export function formatCoupleParents(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  return formatParents(parseParents(raw));
}

function familyHead(raw: string | null | undefined): { honorific: "bapak" | "ibu"; name: string } | null {
  const { father, mother } = parseParents(raw);
  if (father) return { honorific: "bapak", name: father };
  if (mother) return { honorific: "ibu", name: mother };
  return null;
}

export function formatClosingFamily(
  groomParents: string | null | undefined,
  brideParents: string | null | undefined,
): string | null {
  const groom = familyHead(groomParents);
  const bride = familyHead(brideParents);
  if (!groom && !bride) return null;

  const parts: string[] = [];
  if (groom) {
    parts.push(`${groom.honorific === "ibu" ? "Ibu" : "Bapak"} ${groom.name}`);
  }
  if (bride) {
    if (groom && groom.honorific === "bapak" && bride.honorific === "bapak") {
      parts.push(bride.name);
    } else {
      parts.push(`${bride.honorific === "ibu" ? "Ibu" : "Bapak"} ${bride.name}`);
    }
  }

  return `Keluarga besar ${parts.join(" & ")}`;
}
