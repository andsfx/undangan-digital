import { isRsvpClosed } from "./deadline";
import type { GuestData, InvitationPageData, InvitationSettingsData, RsvpAnswer } from "./types";

export type RsvpPage = Pick<InvitationPageData, "id" | "slug" | "events" | "wishes"> & {
  guest?: Pick<GuestData, "id" | "slug" | "displayName" | "seats" | "rsvps">;
  settings: Pick<InvitationSettingsData, "sectionOrder" | "sectionVisibility" | "rsvpDeadline" | "allowGuestMessage">;
};

export interface RsvpState {
  cta: string | null;
  visible: boolean;
  closed: boolean;
  answered: boolean;
  answers: RsvpAnswer[];
}

export function rsvpState(data: RsvpPage, now: Date): RsvpState {
  const { events, guest, settings } = data;
  const visible = settings.sectionOrder.includes("rsvp") && settings.sectionVisibility.rsvp !== false;
  const closed = isRsvpClosed(settings.rsvpDeadline, now);
  const answers = guest?.rsvps.filter((answer) =>
    events.some((event) => event.id === answer.eventId),
  ) ?? [];
  const answered = answers.length > 0;

  let cta: string | null = null;
  if (visible && guest && events.length > 0) {
    if (closed) cta = "Lihat status konfirmasi";
    else if (answered) cta = "Lihat atau ubah jawaban";
    else cta = "Konfirmasi kehadiran";
  } else if (visible && settings.allowGuestMessage) {
    cta = "Kirim ucapan";
  }

  return { cta, visible, closed, answered, answers };
}
