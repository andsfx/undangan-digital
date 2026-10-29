import { Countdown } from "@/components/invitation/countdown";
import { formatEventDay } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function CountdownSection({ data }: { data: InvitationPageData }) {
  const now = Date.now();
  const upcoming = data.events.find((event) => Date.parse(event.startsAt) > now);
  const target = upcoming ?? data.events[0];
  if (!target) return null;

  return (
    <section className="inv-section inv-section--tight inv-countdown-section" id="countdown">
      <h2 className="inv-section__title">Menuju hari bahagia</h2>
      <p className="inv-countdown-section__date">{formatEventDay(target.startsAt)}</p>
      <Countdown targetIso={target.startsAt} />
    </section>
  );
}
