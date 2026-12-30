/**
 * Helper murni untuk workspace undangan: rekomendasi tampilan pratinjau mini
 * per tab, pemetaan tab ke section undangan, dan checklist kesiapan.
 * Tanpa dependensi React/DOM agar mudah diuji dan dipakai di server maupun klien.
 */

/** Segmen tab yang direkomendasikan menampilkan pratinjau mini di desktop. */
const PREVIEW_RECOMMENDED_SEGMENTS: Record<string, true> = {
  "": true,
  "/edit": true,
  "/events": true,
  "/theme": true,
  "/media": true,
  "/gifts": true,
};

const PREVIEW_SECTION_BY_SEGMENT: Record<string, string> = {
  "/events": "events",
  "/media": "gallery",
  "/gifts": "gift",
  "/theme": "couple",
  "/wishes": "rsvp",
};

/** Mengembalikan segmen relatif terhadap `/dashboard/[invitationId]`, atau null. */
export function invitationTabSegment(
  pathname: string,
  invitationId: string,
): string | null {
  const base = `/dashboard/${invitationId}`;
  if (pathname !== base && !pathname.startsWith(`${base}/`)) return null;
  const rest = pathname.slice(base.length);
  // Normalisasi garis miring di ujung agar `/events/` tetap dikenali.
  const trimmed = rest.length > 1 ? rest.replace(/\/+$/, "") : rest;
  return trimmed === "/" ? "" : trimmed;
}

export function isPreviewRecommendedPath(
  pathname: string,
  invitationId: string,
): boolean {
  const segment = invitationTabSegment(pathname, invitationId);
  if (segment === null) return false;
  return PREVIEW_RECOMMENDED_SEGMENTS[segment] === true;
}

export function previewSectionForPath(
  pathname: string,
  invitationId: string,
): { section?: string; skipCover: boolean } {
  const segment = invitationTabSegment(pathname, invitationId);
  if (segment === null) return { skipCover: false };
  const section = PREVIEW_SECTION_BY_SEGMENT[segment];
  if (!section) return { skipCover: false };
  return { section, skipCover: true };
}

export interface ReadinessInput {
  groomNickname: string;
  brideNickname: string;
  groomFullName: string | null;
  brideFullName: string | null;
  groomParents: string | null;
  brideParents: string | null;
  coverPhotoPath: string | null;
  activeEventsCount: number;
  mediaCount: number;
  giftsCount: number;
  themeConfigured: boolean;
  status: string;
  activatedAt: string | null;
  guestCount: number;
}

export interface ReadinessItem {
  key: "couple" | "cover" | "events" | "appearance" | "publish" | "guests";
  label: string;
  detail: string;
  href: string;
  done: boolean;
}

export interface ReadinessChecklist {
  items: ReadinessItem[];
  completedCount: number;
  totalCount: number;
  percent: number;
}

function filled(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Checklist 6 langkah kesiapan undangan. `href` relatif terhadap workspace
 * undangan (mis. `/edit#foto-sampul`), sehingga bisa digabung dengan
 * `/dashboard/${invitationId}` oleh pemanggil.
 */
export function buildReadinessChecklist(input: ReadinessInput): ReadinessChecklist {
  const hasCouple =
    filled(input.groomNickname) &&
    filled(input.brideNickname) &&
    filled(input.groomFullName) &&
    filled(input.brideFullName) &&
    filled(input.groomParents) &&
    filled(input.brideParents);
  const hasCover = filled(input.coverPhotoPath);
  const hasEvents = input.activeEventsCount > 0;
  const hasAppearance =
    input.themeConfigured || input.mediaCount > 0 || input.giftsCount > 0;
  const published = input.status === "active";
  const hasGuests = input.guestCount > 0;

  const items: ReadinessItem[] = [
    {
      key: "couple",
      label: "Mempelai & orang tua",
      detail: hasCouple
        ? "Nama lengkap dan orang tua kedua mempelai sudah lengkap."
        : "Lengkapi nama lengkap serta nama Bapak dan Ibu kedua mempelai.",
      href: "/edit",
      done: hasCouple,
    },
    {
      key: "cover",
      label: "Foto sampul",
      detail: hasCover
        ? "Foto sampul undangan sudah diunggah."
        : "Unggah foto sampul agar halaman pembuka terasa personal.",
      href: "/edit#foto-sampul",
      done: hasCover,
    },
    {
      key: "events",
      label: "Acara aktif",
      detail: hasEvents
        ? `${input.activeEventsCount} acara aktif siap ditampilkan.`
        : "Tambahkan minimal satu acara aktif (akad atau resepsi).",
      href: "/events",
      done: hasEvents,
    },
    {
      key: "appearance",
      label: "Tema, galeri & hadiah",
      detail: hasAppearance
        ? "Tampilan undangan sudah dipersonalisasi."
        : "Sesuaikan warna tampilan, unggah galeri, atau tambahkan info hadiah.",
      href: "/theme",
      done: hasAppearance,
    },
    {
      key: "publish",
      label: "Publikasi",
      detail: published
        ? "Undangan sudah aktif dan bisa dibuka tamu."
        : filled(input.activatedAt)
          ? "Undangan siap dipublikasikan ke tamu."
          : "Paket Lengkap perlu diaktifkan admin sebelum publikasi.",
      href: "/edit#publikasi",
      done: published,
    },
    {
      key: "guests",
      label: "Tamu",
      detail: hasGuests
        ? `${input.guestCount} tamu sudah terdaftar.`
        : "Tambahkan tamu untuk membuat tautan undangan pribadi.",
      href: "/guests",
      done: hasGuests,
    },
  ];

  const completedCount = items.filter((item) => item.done).length;
  const totalCount = items.length;
  return {
    items,
    completedCount,
    totalCount,
    percent: Math.round((completedCount / totalCount) * 100),
  };
}
