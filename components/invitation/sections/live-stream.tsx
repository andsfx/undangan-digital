import type { InvitationPageData } from "@/lib/invitation/types";

export function LiveStreamSection({ data }: { data: InvitationPageData }) {
  if (!data.settings.liveStreamEnabled || !data.settings.liveStreamUrl) return null;

  return (
    <section className="bw-section-wrap" id="live_stream" data-section="live_stream">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Siaran langsung</span></span>
        </div>

        <div className="bw-card" style={{ padding: "28px 24px", textAlign: "center" }}>
          <h2 className="bw-serif" style={{ margin: "0 0 8px", fontSize: "28px", fontWeight: 600, color: "var(--bw-ink)" }}>
            Hadir dari jauh
          </h2>
          <p className="bw-sans" style={{ margin: "0 auto 18px", maxWidth: "520px", fontSize: "13.5px", lineHeight: 1.6, color: "var(--bw-muted)" }}>
            Jika tidak bisa datang, Anda tetap bisa menyaksikan pernikahan kami lewat siaran langsung.
          </p>
          <a
            className="bw-btn bw-btn--primary"
            href={data.settings.liveStreamUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Tonton siaran langsung
          </a>
        </div>
      </div>
    </section>
  );
}
