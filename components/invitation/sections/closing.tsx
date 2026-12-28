import { compactDatePill } from "@/lib/invitation/flight";
import type { InvitationPageData } from "@/lib/invitation/types";

export function ClosingSection({ data }: { data: InvitationPageData }) {
  const primaryDate = data.events[0]?.startsAt;

  return (
    <footer className="bw-section-wrap" id="closing" data-section="closing">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>09</strong>/<span>ARRIVAL &amp; FAREWELL</span>
          </span>
          <span className="bw-sec-meta">TOUCHDOWN</span>
        </div>

        <div className="bw-card bw-closing-card">
          <div className="bw-closing-stamp bw-mono">
            <span style={{ fontSize: "8.5px", letterSpacing: "0.18em", opacity: 0.85 }}>
              THANK YOU FOR FLYING WITH US
            </span>
            <strong style={{ fontSize: "10.5px", letterSpacing: "0.16em" }}>
              ARRIVED • {compactDatePill(primaryDate)}
            </strong>
          </div>

          <p className="bw-serif bw-closing-text">
            Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i
            berkenan hadir dan memberikan doa restu pada hari pernikahan kami. Sampai jumpa di hari
            bahagia!
          </p>

          {data.guest ? (
            <p className="bw-mono bw-closing-guest">PASSENGER: {data.guest.displayName}</p>
          ) : null}

          <div className="bw-mono" style={{ fontSize: "9.5px", letterSpacing: "0.18em", color: "var(--bw-muted)", textTransform: "uppercase" }}>
            KAMI YANG BERBAHAGIA
          </div>

          <p className="bw-serif bw-closing-couple">
            {data.groomNickname} <span className="bw-ticket-amp">&amp;</span> {data.brideNickname}
          </p>

          {data.groomParents || data.brideParents ? (
            <p className="bw-sans" style={{ margin: "4px 0 0", fontSize: "12.5px", color: "var(--bw-muted)" }}>
              {[data.groomParents, data.brideParents].filter(Boolean).join(" & ")}
            </p>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
