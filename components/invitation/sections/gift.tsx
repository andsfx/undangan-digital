import { CopyButton } from "@/components/invitation/copy-button";
import type { InvitationPageData } from "@/lib/invitation/types";

export function GiftSection({ data }: { data: InvitationPageData }) {
  if (data.gifts.length === 0) return null;

  return (
    <section className="inv-section inv-gift" id="gift">
      <h2 className="inv-section__title">Tanda kasih</h2>
      <p className="inv-gift__intro">
        Doa dan kehadiran Anda sudah berarti bagi kami. Bila ingin memberi tanda kasih, berikut
        caranya.
      </p>
      <div className="inv-gift__grid">
        {data.gifts.map((gift) => (
          <article className="inv-gift__card" key={gift.id}>
            <p className="inv-gift__provider">{gift.provider}</p>
            {gift.accountNumber ? (
              <p className="inv-gift__number">{gift.accountNumber}</p>
            ) : null}
            {gift.accountName ? (
              <p className="inv-gift__name">a.n. {gift.accountName}</p>
            ) : null}
            {gift.address ? <p className="inv-gift__address">{gift.address}</p> : null}
            {gift.accountNumber ? (
              <CopyButton value={gift.accountNumber} label="Salin nomor" />
            ) : gift.address ? (
              <CopyButton value={gift.address} label="Salin alamat" />
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
