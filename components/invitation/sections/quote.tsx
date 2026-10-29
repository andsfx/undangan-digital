import type { InvitationPageData } from "@/lib/invitation/types";

export function QuoteSection({ data }: { data: InvitationPageData }) {
  if (!data.quoteText) return null;

  return (
    <section className="inv-section inv-section--narrow inv-quote" id="quote">
      <h2 className="inv-section__title">Firman &amp; Doa</h2>
      <blockquote className="inv-quote__text">“{data.quoteText}”</blockquote>
      {data.quoteSource ? <cite className="inv-quote__source">— {data.quoteSource}</cite> : null}
    </section>
  );
}
