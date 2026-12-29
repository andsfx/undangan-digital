"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { compactDatePill, flightCode } from "@/lib/invitation/flight";
import { formatCoverDate, formatTimeRange } from "@/lib/invitation/format";
import { rsvpState, type RsvpPage } from "@/lib/invitation/rsvp-state";
import { eventSchedule } from "@/lib/invitation/schedule";
import type { InvitationPageData, RsvpAnswer, SectionKey } from "@/lib/invitation/types";
import { Flip, prefersReducedMotion, refreshBoardingTriggers } from "../boarding-motion";
import { InvitationShell, type QuickJumpItem } from "../invitation-shell";
import { ClosingSection, type ClosingData } from "./closing";
import { CoupleSection, type CoupleData } from "./couple";
import { DepartureBoard, HeroDeparture } from "./hero-departure";
import { RsvpSection } from "./rsvp";
import type { MediaItem } from "@/lib/invitation/types";

export interface SectionSlot {
  key: SectionKey;
  content?: ReactNode;
  couple?: {
    data: CoupleData;
    photos: { groom?: MediaItem; bride?: MediaItem };
  };
  closing?: ClosingData;
}

type SessionData = RsvpPage & Pick<InvitationPageData, "groomNickname" | "brideNickname" | "coverUrl"> & {
  settings: Pick<InvitationPageData["settings"], "themeKey" | "musicUrl">;
};

interface InvitationSectionsProps {
  data: SessionData;
  initialNow: number;
  preview: boolean;
  initialOpen?: boolean;
  initialSection?: string;
  slots: SectionSlot[];
  quickNav: QuickJumpItem[];
  desktopNav: QuickJumpItem[];
}

export function InvitationSections({
  data,
  initialNow,
  preview,
  initialOpen = false,
  initialSection,
  slots,
  quickNav,
  desktopNav,
}: InvitationSectionsProps) {
  const [now, setNow] = useState(initialNow);
  const [saved, setSaved] = useState<RsvpAnswer[] | null>(null);
  const [splitRequested, setSplitRequested] = useState(false);
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const heroRef = useRef<HTMLElement>(null);
  const { guest, settings, slug, groomNickname, brideNickname } = data;
  const current = guest && saved ? { ...data, guest: { ...guest, rsvps: saved } } : data;
  const rsvp = rsvpState(current, new Date(now));
  const { event, phase, nextChange } = eventSchedule(data.events, now,
    guest && rsvp.visible ? settings.rsvpDeadline : null);

  useEffect(() => {
    if (!Number.isFinite(nextChange)) return;
    let timer: number;
    const schedule = () => {
      window.clearTimeout(timer);
      const time = Date.now();
      if (time >= nextChange) setNow(time);
      else timer = window.setTimeout(schedule, Math.min(nextChange - time, 2_147_483_647));
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [nextChange]);

  const primaryDate = event?.startsAt;
  const flightNumber = flightCode(groomNickname, brideNickname, primaryDate);
  const compactDate = compactDatePill(primaryDate);
  const board = event && phase && slots.some(({ key }) => key === "countdown")
    ? <DepartureBoard event={event} phase={phase} now={now} /> : null;
  const adjacent = slots[0]?.key === "countdown";
  const split = splitRequested && Boolean(board);
  const track = preview ? null : { invitation: slug, guest: guest?.slug };

  function handleSplit(next: boolean) {
    if (next === splitRequested) return;
    if (!prefersReducedMotion()) {
      const root = heroRef.current?.closest("#undangan") ?? heroRef.current;
      const targets = root?.querySelectorAll('[data-flip-id="hero-main"], [data-flip-id="departure-board"]');
      if (targets?.length) {
        flipStateRef.current = Flip.getState(targets);
      }
    }
    setSplitRequested(next);
  }

  useLayoutEffect(() => {
    const state = flipStateRef.current;
    if (!state) return;
    flipStateRef.current = null;
    Flip.from(state, {
      duration: 0.45,
      ease: "power2.inOut",
      nested: true,
      simple: true,
      onComplete: refreshBoardingTriggers,
    });
  }, [split]);

  return (
    <InvitationShell
      cover={{
        coupleLabel: `${groomNickname} & ${brideNickname}`,
        dateLabel: primaryDate ? formatCoverDate(primaryDate) : "Menyusul",
        compactDate,
        flightNumber,
        timeLabel: event ? formatTimeRange(event.startsAt, event.endsAt) : "Menyusul",
        guestLabel: guest?.displayName ?? "Tamu Kehormatan",
        eventLabel: event?.title ?? "Undangan pernikahan",
        venueLabel: event?.venueName ?? event?.address ?? null,
        seats: guest?.seats ?? null,
        personal: Boolean(guest),
        coverUrl: data.coverUrl,
        barcodeValue: `${slug}:${guest?.slug ?? "umum"}`,
      }}
      musicEnabled={Boolean(settings.musicUrl)}
      musicUrl={settings.musicUrl}
      quickNav={quickNav}
      desktopNav={desktopNav}
      isDemo={!preview && slug === "demo-undangan"}
      initialThemeKey={settings.themeKey}
      contained={preview}
      initialOpen={initialOpen}
      initialSection={initialSection}
      track={track}
    >
      <HeroDeparture
        sectionRef={heroRef}
        groom={groomNickname}
        bride={brideNickname}
        guestName={guest?.displayName}
        code={flightNumber}
        event={event}
        cta={preview && rsvp.cta ? (guest && data.events.length ? "Lihat konfirmasi kehadiran" : "Lihat ucapan") : rsvp.cta}
        hasBoard={Boolean(board)}
        split={split}
        onSplit={handleSplit}
      >
        {adjacent || split ? board : null}
      </HeroDeparture>
      {slots.map(({ key, content, couple, closing }) => {
        if (key === "countdown") {
          if (adjacent || split) return null;
          return (
            <div key={key} className="bw-section-wrap">
              <div className="bw-section-inner">{board}</div>
            </div>
          );
        }
        if (key === "couple" && couple) {
          return (
            <CoupleSection
              key={key}
              data={couple.data}
              photos={couple.photos}
              flightNumber={flightNumber}
              compactDate={compactDate}
            />
          );
        }
        if (key === "closing" && closing) {
          return (
            <ClosingSection
              key={key}
              data={closing}
              compactDate={compactDate}
              hasEvent={Boolean(primaryDate)}
            />
          );
        }
        if (key === "rsvp") {
          return <RsvpSection key={key} data={current} preview={preview} state={rsvp} onSaved={setSaved} />;
        }
        return <Fragment key={key}>{content}</Fragment>;
      })}
    </InvitationShell>
  );
}
