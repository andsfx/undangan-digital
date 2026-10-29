import Image from "next/image";
import type { InvitationPageData } from "@/lib/invitation/types";

export function StorySection({ data }: { data: InvitationPageData }) {
  const items = data.media.filter((item) => item.kind === "story" && item.url);
  if (items.length === 0) return null;

  return (
    <section className="inv-section inv-story" id="story">
      <h2 className="inv-section__title">Kisah kami</h2>
      <div className="inv-story__list">
        {items.map((item) => (
          <figure className="inv-story__item" key={item.id}>
            <Image
              className="inv-story__image"
              src={item.url as string}
              alt={item.caption ?? ""}
              width={item.width ?? 1200}
              height={item.height ?? 1500}
              sizes="(max-width: 720px) 100vw, 720px"
            />
            {item.caption ? <figcaption>{item.caption}</figcaption> : null}
          </figure>
        ))}
      </div>
    </section>
  );
}
