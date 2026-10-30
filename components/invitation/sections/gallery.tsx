import Image from "next/image";
import type { InvitationPageData } from "@/lib/invitation/types";

export function GallerySection({ data }: { data: InvitationPageData }) {
  const items = data.media.filter((item) => item.kind === "gallery" && item.url);
  if (items.length === 0) return null;

  return (
    <section className="inv-section inv-gallery" id="gallery">
      <header className="inv-section__head">
        <span className="inv-label">Album</span>
        <h2 className="inv-section__title">Galeri</h2>
      </header>

      <div className="inv-gallery__grid">
        {items.map((item) => (
          <figure className="inv-gallery__item" key={item.id}>
            <Image
              className="inv-gallery__image"
              src={item.url as string}
              alt={item.caption ?? ""}
              width={item.width ?? 900}
              height={item.height ?? 1200}
              sizes="(max-width: 720px) 45vw, 190px"
            />
            {item.caption ? (
              <figcaption className="inv-gallery__caption">{item.caption}</figcaption>
            ) : null}
          </figure>
        ))}
      </div>
    </section>
  );
}
