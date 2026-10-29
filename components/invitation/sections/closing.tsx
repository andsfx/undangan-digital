import type { InvitationPageData } from "@/lib/invitation/types";

export function ClosingSection({ data }: { data: InvitationPageData }) {
  return (
    <section className="inv-section inv-section--narrow inv-closing" id="closing">
      <h2 className="inv-section__title">Terima kasih</h2>
      <p className="inv-closing__text">
        Merupakan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara berkenan hadir dan memberikan
        doa restu.
      </p>
      {data.guest ? (
        <p className="inv-closing__guest">{data.guest.displayName}</p>
      ) : null}
      <p className="inv-closing__couple">
        {data.groomNickname} &amp; {data.brideNickname}
      </p>
    </section>
  );
}
