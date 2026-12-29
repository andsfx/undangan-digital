import { formatClosingFamily } from "@/lib/invitation/parents";
import type { InvitationPageData } from "@/lib/invitation/types";

export { formatClosingFamily };

export type ClosingData = Pick<
  InvitationPageData,
  "groomNickname" | "brideNickname" | "groomParents" | "brideParents" | "guest"
>;

export function ClosingSection({
  data,
  compactDate,
  hasEvent,
}: {
  data: ClosingData;
  compactDate: string;
  hasEvent: boolean;
}) {
  const stampBottom = hasEvent ? `ARRIVED • ${compactDate}` : "ARRIVED";
  const watermark = `${data.groomNickname.trim().charAt(0).toUpperCase()} & ${data.brideNickname.trim().charAt(0).toUpperCase()}`;
  const closingFamily = formatClosingFamily(data.groomParents, data.brideParents);

  return (
    <footer className="bw-section-wrap" id="closing" data-section="closing">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Salam penutup</span></span>
          <span className="bw-sec-meta">TOUCHDOWN</span>
        </div>

        <div className="bw-card bw-closing-card">
          <div className="bw-watermark bw-serif" aria-hidden="true">
            {watermark}
          </div>

          <div className="bw-closing-inner">
            <div className="bw-closing-stamp">
              <svg
                viewBox="0 0 220 70"
                width="204"
                height="64"
                style={{ display: "block", transform: "rotate(-2deg)" }}
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="3"
                  width="214"
                  height="64"
                  rx="8"
                  fill="none"
                  stroke="var(--bw-accent)"
                  strokeWidth="1.8"
                />
                <rect
                  x="8"
                  y="8"
                  width="204"
                  height="54"
                  rx="5"
                  fill="none"
                  stroke="var(--bw-accent)"
                  strokeWidth="0.8"
                  strokeDasharray="3 3"
                />
                <text
                  x="110"
                  y="30"
                  textAnchor="middle"
                  fill="var(--bw-accent-text)"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="8.4"
                  fontWeight="700"
                  letterSpacing="1.4"
                >
                  THANK YOU FOR FLYING WITH US
                </text>
                <text
                  x="110"
                  y="49"
                  textAnchor="middle"
                  fill="var(--bw-ink)"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="11"
                  fontWeight="700"
                  letterSpacing="2"
                >
                  {stampBottom}
                </text>
              </svg>
              <span className="inv-visually-hidden">
                Thank you for flying with us, {stampBottom}
              </span>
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

            {closingFamily ? (
              <p
                className="bw-sans bw-closing-parents"
                style={{
                  margin: "4px 0 0",
                  fontSize: "12.5px",
                  color: "var(--bw-muted)",
                }}
              >
                {closingFamily}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </footer>
  );
}
