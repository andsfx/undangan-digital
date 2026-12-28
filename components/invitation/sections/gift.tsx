import { CopyButton } from "@/components/invitation/copy-button";
import { QrisBlock } from "@/components/invitation/qris-block";
import { ksuAnim } from "@/lib/invitation/flight";
import type { GiftData, InvitationPageData } from "@/lib/invitation/types";

function giftSubtitle(kind: GiftData["kind"]): string {
  if (kind === "ewallet") return "DIGITAL WALLET PRIORITY";
  return "FIRST CLASS PRIORITY";
}

function ChipIcon({ id }: { id: string }) {
  return (
    <svg width="38" height="28" viewBox="0 0 38 28" fill="none" aria-hidden="true">
      <rect width="38" height="28" rx="5" fill={`url(#${id})`} />
      <path d="M12 0V28M26 0V28M0 10H12M26 10H38M0 18H12M26 18H38" stroke="#7D5E29" strokeOpacity="0.45" strokeWidth="1" />
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="38" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F1DCAA" />
          <stop offset="0.5" stopColor="#C89F55" />
          <stop offset="1" stopColor="#E7CA8E" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function GiftSection({ data }: { data: InvitationPageData }) {
  if (data.gifts.length === 0) return null;
  const digitalGifts = data.gifts.filter((gift) => gift.kind !== "alamat");
  const physicalGifts = data.gifts.filter((gift) => gift.kind === "alamat");

  return (
    <section className="bw-section-wrap" id="gift" data-section="gifts">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>07</strong>/<span>PRIORITY GIFT REGISTRY</span>
          </span>
          <span className="bw-sec-meta">TANDA KASIH</span>
        </div>

        <div className="bw-gifts-intro">
          <h2 className="bw-serif bw-gifts-title" {...ksuAnim("fade-down", 100)}>
            Amplop Digital &amp; Priority Cargo
          </h2>
          <p className="bw-sans bw-gifts-lead" {...ksuAnim("fade-up", 180)}>
            Kehadiran dan doa restu Anda adalah kado terindah bagi perjalanan baru kami. Namun jika
            berkenan mengirimkan tanda kasih secara digital atau fisik, berikut informasi prioritas kami.
          </p>
        </div>

        {digitalGifts.length > 0 ? (
          <div className="bw-bank-grid">
            {digitalGifts.map((gift, index) => (
              <article className="bw-metallic-card" key={gift.id} {...ksuAnim("zoom-in", 180 + index * 70)}>
                <div className="bw-metallic-top">
                  <div>
                    <div className="bw-mono bw-metallic-provider">{gift.provider}</div>
                    <div className="bw-mono bw-metallic-sub">{giftSubtitle(gift.kind)}</div>
                  </div>
                  <ChipIcon id={`bwChipGrad-${index}`} />
                </div>

                {gift.accountNumber ? (
                  <p className="bw-bank-num">{gift.accountNumber}</p>
                ) : null}

                {gift.qrisUrl ? (
                  <QrisBlock key={gift.qrisUrl} src={gift.qrisUrl} provider={gift.provider} />
                ) : null}

                {gift.qrisUnavailable ? (
                  <p className="inv-gift__qris-note" role="alert">
                    Gambar QRIS belum bisa dimuat. Muat ulang halaman atau gunakan nomor rekening yang tersedia.
                  </p>
                ) : null}

                <div className="bw-metallic-foot">
                  <div>
                    <div className="bw-mono bw-card-holder-label">CARD HOLDER</div>
                    <div className="bw-mono bw-card-holder-name">
                      {gift.accountName ?? gift.provider}
                    </div>
                  </div>
                  {gift.accountNumber ? (
                    <CopyButton value={gift.accountNumber} label="Salin Rekening" />
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : null}

        {physicalGifts.map((gift) => (
          <article className="bw-card bw-cargo-card" key={gift.id}>
            <div className="bw-cargo-info">
              <div className="bw-mono" style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.16em", color: "var(--bw-accent-text)", textTransform: "uppercase", marginBottom: "4px" }}>
                PRIORITY CARGO // PENGIRIMAN KADO FISIK
              </div>
              <h3 className="bw-serif" style={{ margin: "0 0 6px", fontSize: "23px", fontWeight: 700, color: "var(--bw-ink)" }}>
                {gift.provider || "Pengiriman Kado Fisik"}
              </h3>
              {gift.accountName ? (
                <div className="bw-sans" style={{ fontSize: "13px", fontWeight: 600, color: "var(--bw-ink)", marginBottom: "4px" }}>
                  {gift.accountName}
                </div>
              ) : null}
              {gift.address ? (
                <p className="bw-sans" style={{ margin: 0, fontSize: "13px", lineHeight: 1.55, color: "var(--bw-muted)" }}>
                  {gift.address}
                </p>
              ) : null}
            </div>
            {gift.address ? (
              <div>
                <CopyButton value={gift.address} label="Salin Alamat" />
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
