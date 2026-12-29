import type { InvitationPageData } from "@/lib/invitation/types";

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
  const stampBottom = hasEvent ? `TIBA · ${compactDate}` : "TERIMA KASIH";

  return (
    <footer className="bw-section-wrap" id="closing" data-section="closing">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Salam penutup</span></span>
        </div>

        <div className="bw-card bw-closing-card">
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
                fontSize="8.2"
                fontWeight="700"
                letterSpacing="1.2"
              >
                TERIMA KASIH ATAS DOA &amp; RESTU
              </text>
              <text
                x="110"
                y="49"
                textAnchor="middle"
                fill="var(--bw-ink)"
                fontFamily="JetBrains Mono, monospace"
                fontSize="11"
                fontWeight="700"
                letterSpacing="1.8"
              >
                {stampBottom}
              </text>
            </svg>
            <span className="inv-visually-hidden">
              Terima kasih{hasEvent ? `, ${compactDate}` : ""}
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
