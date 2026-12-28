"use client";

import Image from "next/image";
import { useState } from "react";
import { couplePhotos } from "@/lib/invitation/couple-media";
import { formatMrzLine, ksuAnim } from "@/lib/invitation/flight";
import type { InvitationPageData, MediaItem } from "@/lib/invitation/types";

interface Person {
  roleCode: "GROOM" | "BRIDE";
  seat: string;
  nickname: string;
  fullName: string | null;
  parents: string | null;
  photo: MediaItem | undefined;
}

function PassportCard({ person, startsAt }: { person: Person; startsAt?: string }) {
  const displayName = person.fullName ?? person.nickname;
  const initial = (person.nickname.trim()[0] ?? person.roleCode[0]).toUpperCase();
  const dir = person.roleCode === "GROOM" ? "fade-right" : "fade-left";

  return (
    <article className="bw-card bw-passport-card">
      <div className="bw-passport-top bw-mono">
        <span {...ksuAnim("fade-down", 150)}>PASSPORT BIODATA • {person.roleCode}</span>
        <span className="bw-passport-seat">SEAT {person.seat}</span>
      </div>

      <div className="bw-passport-body">
        <div
          className={`bw-monogram-seal${person.photo?.url ? " bw-monogram-seal--photo" : ""}`}
          {...ksuAnim(dir, 180)}
        >
          {person.photo?.url ? (
            <Image
              src={person.photo.url}
              alt={displayName}
              width={person.photo.width ?? 600}
              height={person.photo.height ?? 750}
              sizes="96px"
            />
          ) : (
            <span>{initial}</span>
          )}
        </div>

        <div className="bw-passport-info">
          <div className="bw-passport-field-label bw-mono">SURNAME / GIVEN NAME</div>
          <h3 className="bw-serif bw-passport-name" {...ksuAnim(dir, 180)}>
            {displayName}
          </h3>
          {person.parents ? (
            <p className="bw-sans bw-passport-parents" {...ksuAnim("fade-up", 220)}>
              {person.parents}
            </p>
          ) : null}
        </div>
      </div>

      <div className="bw-mrz">{formatMrzLine(displayName, startsAt)}</div>
    </article>
  );
}

export function CoupleSection({ data }: { data: InvitationPageData }) {
  const [swapped, setSwapped] = useState(false);
  const photos = couplePhotos(data.media);
  const primaryDate = data.events[0]?.startsAt;

  const groom: Person = {
    roleCode: "GROOM",
    seat: "01A",
    nickname: data.groomNickname,
    fullName: data.groomFullName,
    parents: data.groomParents,
    photo: photos.groom,
  };

  // Slot kedua sengaja tidak fallback ke foto pertama: satu foto couple hanya
  // untuk mempelai pria, kartu wanita tampil dengan monogram sampai foto keduanya ada.
  const bride: Person = {
    roleCode: "BRIDE",
    seat: "01B",
    nickname: data.brideNickname,
    fullName: data.brideFullName,
    parents: data.brideParents,
    photo: photos.bride,
  };

  const ordered = swapped ? [bride, groom] : [groom, bride];

  return (
    <section className="bw-section-wrap" id="couple" data-section="profiles">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>03</strong>/<span>PASSENGER MANIFEST</span>
          </span>
          <button
            type="button"
            className="bw-btn bw-btn--outline bw-btn--sm bw-mono"
            style={{ fontSize: "10px" }}
            onClick={() => setSwapped((current) => !current)}
          >
            {swapped ? "⇄ Tukar Urutan (Wanita – Pria)" : "⇄ Tukar Urutan (Pria – Wanita)"}
          </button>
        </div>

        <div className="bw-passport-grid">
          {ordered.map((person) => (
            <PassportCard key={person.roleCode} person={person} startsAt={primaryDate} />
          ))}
        </div>
      </div>
    </section>
  );
}
