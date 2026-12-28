import { GalleryLightbox } from "@/components/invitation/gallery-lightbox";
import { ksuAnim } from "@/lib/invitation/flight";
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
    <section className="bw-section-wrap" id="gallery" data-section="gallery">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>06</strong>/<span>CABIN GALLERY</span>
          </span>
          <span className="bw-sec-meta">{items.length} FOTO MOMEN</span>
        </div>

        <div className="bw-card bw-gallery-card" {...ksuAnim("fade-up", 120)}>
          <GalleryLightbox items={items} />
        </div>
      </div>
    </section>
  );
}
