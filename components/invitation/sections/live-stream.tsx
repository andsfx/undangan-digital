import type { InvitationPageData } from "@/lib/invitation/types";

export function LiveStreamSection({ data }: { data: InvitationPageData }) {
  if (!data.settings.liveStreamEnabled || !data.settings.liveStreamUrl) return null;

  return (
    <section className="inv-section inv-section--narrow inv-live" id="live_stream">
      <h2 className="inv-section__title">Live streaming</h2>
      <p className="inv-live__text">
        Bagi keluarga dan sahabat yang tidak dapat hadir, acara dapat disaksikan secara langsung.
      </p>
      <a
        className="inv-button"
        href={data.settings.liveStreamUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Tonton live streaming
      </a>
    </section>
  );
}
