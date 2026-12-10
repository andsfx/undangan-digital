import { GalleryLightbox } from "@/components/invitation/gallery-lightbox";
import type { InvitationPageData } from "@/lib/invitation/types";

export function GallerySection({ data }: { data: InvitationPageData }) {
  const items = data.media
    .filter((item): item is typeof item & { url: string } => item.kind === "gallery" && Boolean(item.url))
    .map((item) => ({
      id: item.id,
      url: item.url,
      caption: item.caption,
      width: item.width,
      height: item.height,
    }));
  if (items.length === 0) return null;

  return (
    <section className="inv-section inv-gallery" id="gallery">
      <header className="inv-section__head">
        <span className="inv-label">Album</span>
        <h2 className="inv-section__title">Galeri</h2>
      </header>

      <GalleryLightbox items={items} />
    </section>
  );
}
