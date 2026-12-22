import Image from "next/image";
import { couplePhotos } from "@/lib/invitation/couple-media";
import type { InvitationPageData, MediaItem } from "@/lib/invitation/types";

interface Person {
  role: string;
  nickname: string;
  fullName: string | null;
  parents: string | null;
  photo: MediaItem | undefined;
}

function PassengerCard({ person, index }: { person: Person; index: number }) {
  return (
    <article className="inv-passenger">
      <div className="inv-passenger__head">
        <span className="inv-label">Mempelai {String(index).padStart(2, "0")}</span>
        <span className="inv-label">{person.role}</span>
      </div>

      {person.photo?.url ? (
        <div className="inv-passenger__frame">
          <Image
            className="inv-passenger__photo"
            src={person.photo.url}
            alt=""
            width={person.photo.width ?? 900}
            height={person.photo.height ?? 1100}
            sizes="(max-width: 720px) 100vw, 430px"
          />
        </div>
      ) : null}

      <h3 className="inv-passenger__name">{person.fullName ?? person.nickname}</h3>
      {person.fullName && person.fullName !== person.nickname ? (
        <p className="inv-script inv-passenger__nick">{person.nickname}</p>
      ) : null}
      {person.parents ? <p className="inv-passenger__parents">{person.parents}</p> : null}
    </article>
  );
}

export function CoupleSection({ data }: { data: InvitationPageData }) {
  const photos = couplePhotos(data.media);

  const groom: Person = {
    role: "Mempelai pria",
    nickname: data.groomNickname,
    fullName: data.groomFullName,
    parents: data.groomParents,
    photo: photos.groom,
  };
  // Slot kedua sengaja tidak fallback ke foto pertama: satu foto couple hanya
  // untuk mempelai pria, kartu wanita tampil tanpa foto sampai foto keduanya ada.
  const bride: Person = {
    role: "Mempelai wanita",
    nickname: data.brideNickname,
    fullName: data.brideFullName,
    parents: data.brideParents,
    photo: photos.bride,
  };

  return (
    <section className="inv-section inv-couple" id="couple">
      <header className="inv-section__head">
        <span className="inv-label">Mempelai</span>
        <h2 className="inv-section__title">Kedua mempelai</h2>
      </header>

      <div className="inv-couple__list">
        <PassengerCard person={groom} index={1} />
        <span className="inv-script inv-couple__join" aria-hidden="true">
          dan
        </span>
        <PassengerCard person={bride} index={2} />
      </div>
    </section>
  );
}
