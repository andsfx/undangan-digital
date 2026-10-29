import type { InvitationPageData } from "@/lib/invitation/types";

interface Person {
  role: string;
  nickname: string;
  fullName: string | null;
  parents: string | null;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function PersonCard({ person }: { person: Person }) {
  return (
    <article className="inv-person">
      <div className="inv-person__monogram" aria-hidden="true">
        {initials(person.fullName ?? person.nickname)}
      </div>
      <p className="inv-person__role">{person.role}</p>
      <h3 className="inv-person__name">{person.fullName ?? person.nickname}</h3>
      {person.fullName && person.fullName !== person.nickname ? (
        <p className="inv-person__nickname">“{person.nickname}”</p>
      ) : null}
      {person.parents ? <p className="inv-person__parents">{person.parents}</p> : null}
    </article>
  );
}

export function CoupleSection({ data }: { data: InvitationPageData }) {
  const groom: Person = {
    role: "Mempelai Pria",
    nickname: data.groomNickname,
    fullName: data.groomFullName,
    parents: data.groomParents,
  };
  const bride: Person = {
    role: "Mempelai Wanita",
    nickname: data.brideNickname,
    fullName: data.brideFullName,
    parents: data.brideParents,
  };

  return (
    <section className="inv-section inv-couple" id="couple">
      <h2 className="inv-section__title">Kami yang berbahagia</h2>
      <div className="inv-couple__grid">
        <PersonCard person={groom} />
        <p className="inv-couple__join" aria-hidden="true">
          &amp;
        </p>
        <PersonCard person={bride} />
      </div>
    </section>
  );
}
