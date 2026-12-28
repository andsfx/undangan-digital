"use client";

import { useState } from "react";
import { Countdown } from "@/components/invitation/countdown";
import { IcsButton } from "@/components/invitation/ics-button";
import { compactDatePill, flightCode, ksuAnim } from "@/lib/invitation/flight";
import { calendarUrl, formatEventDay, formatEventTime } from "@/lib/invitation/format";
import type { EventData, InvitationPageData } from "@/lib/invitation/types";

interface HeroDepartureProps {
  data: InvitationPageData;
  targetEvent: EventData | null;
  showCountdown: boolean;
}

export function HeroDeparture({ data, targetEvent, showCountdown }: HeroDepartureProps) {
  const [splitMode, setSplitMode] = useState(false);
  const flightNo = flightCode(data.groomNickname, data.brideNickname, targetEvent?.startsAt);
  const compactDate = compactDatePill(targetEvent?.startsAt);
  const startTime = targetEvent ? formatEventTime(targetEvent.startsAt) : "";
  const fullDay = targetEvent ? formatEventDay(targetEvent.startsAt) : "Undangan Pernikahan";
  const canRsvp =
    data.settings.sectionVisibility["rsvp"] !== false &&
    (Boolean(data.guest) || data.settings.allowGuestMessage);

  function scrollToRsvp() {
    const target = document.getElementById("rsvp");
    if (!target) return;
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 84);
    window.scrollTo({ top, behavior: "smooth" });
  }

  return (
    <section className="bw-section-wrap" id="countdown" data-section="hero">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker" {...ksuAnim("fade-left", 60)}>
            <strong>01</strong>/<span>DEPARTURE BOARD</span>
          </span>
          {showCountdown && targetEvent ? (
            <div className="bw-seg" role="group" aria-label="Mode tampilan Departure Board">
              <button
                type="button"
                className={`bw-seg-btn${!splitMode ? " is-active" : ""}`}
                onClick={() => setSplitMode(false)}
              >
                Boarding Focus
              </button>
              <button
                type="button"
                className={`bw-seg-btn${splitMode ? " is-active" : ""}`}
                onClick={() => setSplitMode(true)}
              >
                Split-Flap Board
              </button>
            </div>
          ) : null}
        </div>

        <div className={`bw-hero-grid${splitMode && showCountdown && targetEvent ? " is-split" : ""}`}>
          <div className="bw-card bw-hero-main">
            <div className="bw-flight-badge" {...ksuAnim("fade-down", 80)}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
              </svg>
              <span>FLIGHT {flightNo} • DIRECT TO FOREVER</span>
            </div>

            <h1 className="bw-serif bw-hero-title" tabIndex={-1} {...ksuAnim("blur-in", 150)}>
              {data.groomNickname}{" "}
              <span className="bw-ticket-amp">&amp;</span>{" "}
              {data.brideNickname}
            </h1>

            <p className="bw-mono bw-hero-date" {...ksuAnim("zoom-in", 220)}>
              {fullDay.toUpperCase()}
              {targetEvent?.venueName ? ` • ${targetEvent.venueName.toUpperCase()}` : ""}
            </p>

            <p className="bw-sans bw-hero-sub" {...ksuAnim("fade-up", 200)}>
              Dengan penuh rasa syukur, kami mengundang Anda untuk menjadi bagian dari penerbangan
              terindah menuju babak baru kehidupan kami.
            </p>

            <div className="bw-mono bw-passenger-chip" {...ksuAnim("fade-up", 260)}>
              <span>PASSENGER: </span>
              <strong>{data.guest?.displayName ?? "Tamu Kehormatan"}</strong>
            </div>

            <div className="bw-hero-actions" {...ksuAnim("bounce-in", 360)}>
              {targetEvent ? (
                <>
                  <IcsButton event={targetEvent} />
                  <a
                    className="bw-btn bw-btn--outline"
                    href={calendarUrl(targetEvent)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Google Calendar
                  </a>
                </>
              ) : null}
              {canRsvp ? (
                <button type="button" className="bw-btn bw-btn--outline" onClick={scrollToRsvp}>
                  Online Check-In
                </button>
              ) : null}
            </div>
          </div>

          {showCountdown && targetEvent ? (
            <div className="bw-solari-board" {...ksuAnim("zoom-in", 280)}>
              <div className="bw-solari-head">
                <span className="bw-solari-status bw-mono">
                  <span className="bw-status-dot" aria-hidden="true" />
                  <span>DEPARTURE STATUS: ON TIME</span>
                </span>
                <span className="bw-solari-date bw-mono">
                  {compactDate}
                  {startTime ? ` • ${startTime}` : ""}
                </span>
              </div>

              <Countdown targetIso={targetEvent.startsAt} />

              <div className="bw-solari-foot bw-mono">
                <span>
                  GATE A1 • {(targetEvent.venueName ?? targetEvent.title).toUpperCase()}
                </span>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  style={{ color: "var(--bw-accent)", flexShrink: 0 }}
                >
                  <path d="M21 12c0 .9-.7 1.6-1.6 1.6h-5.2l-3.7 7.1H8.4l2.1-7.1H5.8l-1.5 2.1H2.8l.9-3.7-.9-3.7h1.5l1.5 2.1h4.7L8.4 3.3h2.1l3.7 7.1h5.2c.9 0 1.6.7 1.6 1.6z" />
                </svg>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
