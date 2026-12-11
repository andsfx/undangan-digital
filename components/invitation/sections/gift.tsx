import { CopyButton } from "@/components/invitation/copy-button";
import { QrisBlock } from "@/components/invitation/qris-block";
import type { GiftData, InvitationPageData } from "@/lib/invitation/types";

function giftKindLabel(kind: GiftData["kind"]): string {
  if (kind === "ewallet") return "E-wallet";
  if (kind === "alamat") return "Kirim hadiah";
  return "Transfer bank";
}

export function GiftSection({ data }: { data: InvitationPageData }) {
  if (data.gifts.length === 0) return null;

  return (
    <section className="inv-section inv-gift" id="gift">
      <header className="inv-section__head">
        <span className="inv-label">Tanda kasih</span>
        <h2 className="inv-section__title">Kirim hadiah</h2>
        <p className="inv-section__lead">
          Doa restu Anda adalah bekal terbaik. Bila ingin memberi tanda kasih, ini caranya.
        </p>
      </header>

      <div className="inv-gift__grid">
        {data.gifts.map((gift) => (
          <article className="inv-gift__card" key={gift.id}>
            <div className="inv-gift__head">
              <span className="inv-label">{giftKindLabel(gift.kind)}</span>
              <span className="inv-label">{gift.provider}</span>
            </div>

            <div className="inv-gift__body">
              {gift.accountNumber ? (
                <p className="inv-gift__number">{gift.accountNumber}</p>
              ) : null}
              {gift.accountName ? (
                <p className="inv-gift__name">a.n. {gift.accountName}</p>
              ) : null}
              {gift.address ? <p className="inv-gift__address">{gift.address}</p> : null}
            </div>

            {gift.qrisUrl ? <QrisBlock key={gift.qrisUrl} src={gift.qrisUrl} provider={gift.provider} /> : null}
            {gift.qrisUnavailable ? (
              <p className="inv-gift__qris-note" role="alert">
                Gambar QRIS belum bisa dimuat. Muat ulang halaman atau gunakan nomor rekening yang tersedia.
              </p>
            ) : null}

            <div className="inv-gift__stub">
              {gift.accountNumber ? (
                <CopyButton value={gift.accountNumber} label="Salin nomor" />
              ) : gift.address ? (
                <CopyButton value={gift.address} label="Salin alamat" />
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
