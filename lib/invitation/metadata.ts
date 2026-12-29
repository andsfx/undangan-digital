import type { Metadata } from "next";
import { formatEventDay } from "./format";
import { eventSchedule } from "./schedule";
import type { InvitationPageData } from "./types";

export const NOINDEX_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: { index: false, follow: false },
};

export function buildInvitationMetadata(
  data: InvitationPageData,
  guestLabel: string | null,
): Metadata {
  const couple = `${data.groomNickname} & ${data.brideNickname}`;
  const title = guestLabel ? `Undangan untuk ${guestLabel} — ${couple}` : `${couple} — Undangan Pernikahan`;

  const { event } = eventSchedule(data.events, Date.now());
  const date = event ? formatEventDay(event.startsAt) : null;
  const fullCouple = `${data.groomFullName ?? data.groomNickname} & ${data.brideFullName ?? data.brideNickname}`;
  const description = `Undangan pernikahan ${fullCouple}${date ? `, ${date}` : ""}.`;

  return {
    title,
    description,
    robots: NOINDEX_ROBOTS,
    openGraph: {
      title,
      description,
      // URL publik undangan (bukan tautan tamu) supaya pratinjau tetap satu kanonik.
      url: `/${data.slug}`,
      type: "website",
      locale: "id_ID",
      siteName: couple,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}
