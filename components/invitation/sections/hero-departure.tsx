import type { ReactNode, RefObject } from "react";
import { Countdown } from "../countdown";
import { IcsButton } from "../ics-button";
import { compactDatePill } from "@/lib/invitation/flight";
import { calendarUrl, formatEventDay, formatEventTime } from "@/lib/invitation/format";
import type { EventPhase } from "@/lib/invitation/schedule";
import type { EventData } from "@/lib/invitation/types";

interface HeroDepartureProps {
  sectionRef?: RefObject<HTMLElement | null>;
  groom: string;
  bride: string;
  guestName?: string;
  code: string;
  event?: EventData;
  cta: string | null;
  hasBoard: boolean;
  split: boolean;
  onSplit: (split: boolean) => void;
  children: ReactNode;
}

export function HeroDeparture({
  sectionRef, groom, bride, guestName, code, event, cta, hasBoard, split, onSplit, children,
}: HeroDepartureProps) {
  return (
    <section ref={sectionRef} className="bw-section-wrap" id="hero" data-section="hero">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">Undangan pernikahan</span>
          {hasBoard ? (
            <div className="bw-seg" role="group" aria-label="Tampilan papan waktu">
              <button type="button" className={`bw-seg-btn${!split ? " is-active" : ""}`}
                aria-pressed={!split} onClick={() => onSplit(false)}>Fokus</button>
              <button type="button" className={`bw-seg-btn${split ? " is-active" : ""}`}
                aria-pressed={split} onClick={() => onSplit(true)}>Berdampingan</button>
            </div>
          ) : null}
        </div>

        <div className={`bw-hero-grid${split ? " is-split" : ""}`}>
          <div className="bw-card bw-hero-main" data-flip-id="hero-main">
            <div className="bw-flight-badge">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
              </svg>
              <span>Kode undangan {code}</span>
            </div>
            <h1 className="bw-serif bw-hero-title" tabIndex={-1}>
              {groom} <span className="bw-ticket-amp">&amp;</span> {bride}
            </h1>
            <p className="bw-mono bw-hero-date">
              {event ? formatEventDay(event.startsAt) : "Tanggal menyusul"}
              {event?.venueName ? ` · ${event.venueName}` : ""}
            </p>
            <p className="bw-sans bw-hero-sub">
              Kami mengundang Anda untuk merayakan hari pernikahan kami.
            </p>
            <div className="bw-mono bw-passenger-chip">
              Untuk <strong>{guestName ?? "Tamu Kehormatan"}</strong>
            </div>
            {event || cta ? (
              <div className="bw-hero-actions">
                {event ? (
                  <>
                    <IcsButton event={event} />
                    <a className="bw-btn bw-btn--outline" href={calendarUrl(event)}
                      target="_blank" rel="noopener noreferrer">Google Calendar</a>
                  </>
                ) : null}
                {cta ? <a className="bw-btn bw-btn--outline" href="#rsvp">{cta}</a> : null}
              </div>
            ) : null}
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}

const STATUS: Record<EventPhase, string> = {
  upcoming: "Hitung mundur",
  ongoing: "Sedang berlangsung",
  started: "Waktu mulai sudah lewat",
  ended: "Acara selesai",
};

export function DepartureBoard({ event, phase, now }: { event: EventData; phase: EventPhase; now: number }) {
  return (
    <section
      id="countdown"
      data-section="countdown"
      data-flip-id="departure-board"
      aria-label="Waktu acara"
      className="bw-solari-board"
    >
      <div className="bw-solari-head">
        <span className="bw-solari-status bw-mono" role="status">
          <span className="bw-status-dot" aria-hidden="true" />
          {STATUS[phase]}
        </span>
        <time className="bw-solari-date bw-mono" dateTime={event.startsAt}>
          {compactDatePill(event.startsAt)} · {formatEventTime(event.startsAt)}
        </time>
      </div>
      {phase === "upcoming" ? (
        <Countdown key={event.startsAt} target={Date.parse(event.startsAt)} initialNow={now} />
      ) : (
        <p className="bw-countdown-finished bw-sans">
          {phase === "ended" ? "Terima kasih atas doa dan kehadiran Anda." : formatEventDay(event.startsAt)}
        </p>
      )}
      <div className="bw-solari-foot bw-mono">
        <span>{event.title}</span>
        {event.venueName ? <span>{event.venueName}</span> : null}
      </div>
    </section>
  );
}
