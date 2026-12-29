import type { EventData } from "./types";

export type EventPhase = "upcoming" | "ongoing" | "started" | "ended";

export function eventSchedule(events: EventData[], now: number, deadline: string | null = null) {
  let ongoing: EventData | undefined;
  let upcoming: EventData | undefined;
  let past: EventData | undefined;
  let nextChange = Infinity;

  // Urutan kartu ditentukan pemilik, bukan urutan waktu. Jangan mengurutkan ulang data tamu.
  for (const event of events) {
    const start = Date.parse(event.startsAt);
    const end = event.endsAt ? Date.parse(event.endsAt) : null;
    if (start > now) {
      if (!upcoming || start < Date.parse(upcoming.startsAt)) upcoming = event;
      nextChange = Math.min(nextChange, start);
    } else if (end !== null && end > now) {
      if (!ongoing || start < Date.parse(ongoing.startsAt)) ongoing = event;
      nextChange = Math.min(nextChange, end);
    } else if (!past || start > Date.parse(past.startsAt)) {
      past = event;
    }
  }

  if (deadline) {
    const closes = Date.parse(`${deadline}T23:59:59.999+07:00`) + 1;
    if (closes > now) nextChange = Math.min(nextChange, closes);
  }

  const event = ongoing ?? upcoming ?? past;
  const phase: EventPhase | null = ongoing ? "ongoing" : upcoming ? "upcoming"
    : past ? (past.endsAt ? "ended" : "started") : null;
  return { event, phase, nextChange };
}
