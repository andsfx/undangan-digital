"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { Flip, prefersReducedMotion } from "@/components/invitation/boarding-motion";
import { formatCoupleParents } from "@/lib/invitation/parents";
import type { InvitationPageData, MediaItem } from "@/lib/invitation/types";

interface Person {
  role: "Mempelai pria" | "Mempelai wanita";
  nickname: string;
  fullName: string | null;
  parents: string | null;
  photo: MediaItem | undefined;
}

function PassportCard({
  person,
  flightNumber,
  compactDate,
}: {
  person: Person;
  flightNumber: string;
  compactDate: string;
}) {
  const displayName = person.fullName || person.nickname;
  const displayParents = formatCoupleParents(person.parents);
  const initial = person.nickname.trim().charAt(0).toUpperCase();

  return (
    <article className="bw-card bw-passport-card" data-flip-id={person.role}>
      <div className="bw-passport-top bw-mono">
        <span>{person.role}</span>
      </div>

      <div className="bw-passport-body">
        <div className={`bw-monogram-seal${person.photo?.url ? " bw-monogram-seal--photo" : ""}`}>
          {person.photo?.url ? (
            <Image
              src={person.photo.url}
              alt={displayName}
              width={person.photo.width ?? 600}
              height={person.photo.height ?? 750}
              unoptimized
            />
          ) : (
            <span aria-hidden="true">{initial}</span>
          )}
        </div>

        <div className="bw-passport-info">
          <h3 className="bw-serif bw-passport-name">{displayName}</h3>
          {displayParents ? <p className="bw-sans bw-passport-parents">{displayParents}</p> : null}
        </div>
      </div>

      <div className="bw-mrz">
        <span className="bw-mrz-code">{flightNumber}</span>
        <svg
          className="bw-mrz-plane"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M21 12c0 .9-.7 1.6-1.6 1.6h-5.2l-3.7 7.1H8.4l2.1-7.1H5.8l-1.5 2.1H2.8l.9-3.7-.9-3.7h1.5l1.5 2.1h4.7L8.4 3.3h2.1l3.7 7.1h5.2c.9 0 1.6.7 1.6 1.6z" />
        </svg>
        <span className="bw-mrz-date">{compactDate}</span>
      </div>
    </article>
  );
}

export type CoupleData = Pick<InvitationPageData,
  "groomNickname" | "groomFullName" | "groomParents" | "brideNickname" | "brideFullName" | "brideParents">;

export function CoupleSection({
  data,
  photos,
  flightNumber,
  compactDate,
}: {
  data: CoupleData;
  photos: { groom?: MediaItem; bride?: MediaItem };
  flightNumber: string;
  compactDate: string;
}) {
  const [swapped, setSwapped] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);

  const groom: Person = {
    role: "Mempelai pria",
    nickname: data.groomNickname,
    fullName: data.groomFullName,
    parents: data.groomParents,
    photo: photos.groom,
  };

  // Slot kedua sengaja tidak fallback ke foto pertama: satu foto couple hanya
  // untuk mempelai pria, kartu wanita tampil dengan monogram sampai foto keduanya ada.
  const bride: Person = {
    role: "Mempelai wanita",
    nickname: data.brideNickname,
    fullName: data.brideFullName,
    parents: data.brideParents,
    photo: photos.bride,
  };

  const ordered = swapped ? [bride, groom] : [groom, bride];

  function handleSwap() {
    if (!prefersReducedMotion() && gridRef.current) {
      const cards = gridRef.current.querySelectorAll(".bw-passport-card");
      if (cards.length) {
        flipStateRef.current = Flip.getState(cards);
      }
    }
    setSwapped((current) => !current);
  }

  useLayoutEffect(() => {
    const state = flipStateRef.current;
    if (!state) return;
    flipStateRef.current = null;
    Flip.from(state, {
      duration: 0.45,
      ease: "power2.inOut",
      simple: true,
    });
  }, [swapped]);

  return (
    <section className="bw-section-wrap" id="couple" data-section="profiles">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Kedua mempelai</span></span>
          <button
            type="button"
            className="bw-btn bw-btn--outline bw-btn--sm bw-mono"
            aria-label={`Tukar urutan, tampilkan ${ordered[1].nickname} lebih dulu`}
            aria-controls="couple-profiles"
            onClick={handleSwap}
          >
            Tukar urutan
          </button>
        </div>

        <div ref={gridRef} className="bw-passport-grid" id="couple-profiles">
          {ordered.map((person) => (
            <PassportCard
              key={person.role}
              person={person}
              flightNumber={flightNumber}
              compactDate={compactDate}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
