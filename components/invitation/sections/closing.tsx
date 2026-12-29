import type { InvitationPageData } from "@/lib/invitation/types";

export function ClosingSection({ data }: { data: InvitationPageData }) {
  return (
    <footer className="bw-section-wrap" id="closing" data-section="closing">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Salam penutup</span></span>
        </div>

        <div className="bw-card bw-closing-card">
          <div className="bw-closing-stamp bw-mono">
            <strong style={{ fontSize: "11px", letterSpacing: "0.16em" }}>
              Terima kasih
            </strong>
          </div>

          <p className="bw-serif bw-closing-text">
            Kami bahagia jika Anda berkenan hadir dan memberi doa restu saat kami memulai perjalanan
            bersama. Sampai jumpa di hari pernikahan kami!
          </p>

          {data.guest ? (
            <p className="bw-mono bw-closing-guest">
              Untuk {data.guest.displayName}
            </p>
          ) : null}

          <div
            className="bw-mono bw-closing-label"
            style={{
              fontSize: "9.5px",
              letterSpacing: "0.18em",
              color: "var(--bw-muted)",
              textTransform: "uppercase",
            }}
          >
            KAMI YANG BERBAHAGIA
          </div>

          <p className="bw-serif bw-closing-couple">
            {data.groomNickname} <span className="bw-ticket-amp">&amp;</span> {data.brideNickname}
          </p>

          {data.groomParents || data.brideParents ? (
            <p
              className="bw-sans bw-closing-parents"
              style={{
                margin: "4px 0 0",
                fontSize: "12.5px",
                color: "var(--bw-muted)",
              }}
            >
              {[data.groomParents, data.brideParents].filter(Boolean).join(" & ")}
            </p>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
