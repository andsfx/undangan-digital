import Image from "next/image";
import type { InvitationPageData } from "@/lib/invitation/types";

export function StorySection({ data }: { data: InvitationPageData }) {
  const items = data.media.filter((item) => item.kind === "story" && item.url);
  if (items.length === 0) return null;

  return (
    <section className="inv-section inv-story" id="story">
      <header className="inv-section__head">
        <span className="inv-label">Album perjalanan</span>
        <h2 className="inv-section__title">Kisah kami</h2>
      </header>

      <div className="inv-story__list">
        {items.map((item, index) => (
          <figure
            className={`inv-story__item${index % 2 === 1 ? " inv-story__item--reverse" : ""}`}
            key={item.id}
          >
            <div className="inv-story__frame">
              <Image
                className="inv-story__image"
                src={item.url as string}
                alt={item.caption ?? ""}
                width={item.width ?? 1200}
                height={item.height ?? 1500}
                sizes="(max-width: 720px) 62vw, 260px"
              />
              <span className="inv-story__stamp" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
            </div>
            {item.caption ? (
              <figcaption className="inv-story__caption">{item.caption}</figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      <p className="inv-script inv-story__note">...dan perjalanan kami baru saja dimulai.</p>
    </section>
  );
}
