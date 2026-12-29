"use client";

import Image from "next/image";
import { useState } from "react";
import { ksuAnim } from "@/lib/invitation/flight";
import type { InvitationPageData, MediaItem } from "@/lib/invitation/types";

interface Person {
  role: "Mempelai pria" | "Mempelai wanita";
  nickname: string;
  fullName: string | null;
  parents: string | null;
  photo: MediaItem | undefined;
}

function PassportCard({ person }: { person: Person }) {
  const displayName = person.fullName || person.nickname;
  const initial = person.nickname.trim().charAt(0).toUpperCase();

  return (
    <article className="bw-card bw-passport-card">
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
          {person.parents ? <p className="bw-sans bw-passport-parents">{person.parents}</p> : null}
        </div>
      </div>

      {displayName !== person.nickname ? (
        <div className="bw-mrz">Nama panggilan: {person.nickname}</div>
      ) : null}
    </article>
  );
}

type CoupleData = Pick<InvitationPageData,
  "groomNickname" | "groomFullName" | "groomParents" | "brideNickname" | "brideFullName" | "brideParents">;

export function CoupleSection({ data, photos }: {
  data: CoupleData;
  photos: { groom?: MediaItem; bride?: MediaItem };
}) {
  const [swapped, setSwapped] = useState(false);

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
            onClick={() => setSwapped((current) => !current)}
          >
            Tukar urutan
          </button>
        </div>

        <div className="bw-passport-grid" id="couple-profiles" {...ksuAnim("fade-up", 150)}>
          {ordered.map((person) => (
            <PassportCard key={person.role} person={person} />
          ))}
        </div>
      </div>
    </section>
  );
}
