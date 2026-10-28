import type { InvitationPageData } from "@/lib/invitation/types";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function CoupleSection({ data }: { data: InvitationPageData }) {
  const people = [
    {
      role: "Mempelai Pria",
      nickname: data.groomNickname,
      fullName: data.groomFullName,
      parents: data.groomParents,
    },
    {
      role: "Mempelai Wanita",
      nickname: data.brideNickname,
      fullName: data.brideFullName,
      parents: data.brideParents,
    },
  ];

  return (
    <section className="inv-section inv-couple" id="couple">
      <p className="inv-eyebrow">Kami yang berbahagia</p>
      <div className="inv-couple__grid">
        {people.map((person) => (
          <article className="inv-person" key={person.role}>
            <div className="inv-person__monogram" aria-hidden="true">
              {initials(person.fullName ?? person.nickname)}
            </div>
            <p className="inv-person__role">{person.role}</p>
            <h2 className="inv-person__name">{person.fullName ?? person.nickname}</h2>
            {person.fullName && person.fullName !== person.nickname ? (
              <p className="inv-person__nickname">“{person.nickname}”</p>
            ) : null}
            {person.parents ? <p className="inv-person__parents">{person.parents}</p> : null}
          </article>
        ))}
      </div>
      <p className="inv-couple__join" aria-hidden="true">
        &amp;
      </p>
    </section>
  );
}
