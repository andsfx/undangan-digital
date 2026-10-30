import type { InvitationPageData } from "@/lib/invitation/types";

export function QuoteSection({ data }: { data: InvitationPageData }) {
  if (!data.quoteText) return null;

  return (
    <section className="inv-section inv-quote" id="quote">
      <span className="inv-label inv-quote__eyebrow">Salam hangat</span>
      <div className="inv-quote__ornament" aria-hidden="true">
        <svg viewBox="0 0 120 12" focusable="false">
          <path d="M2 8c10-8 20 8 30 0s20 8 30 0 20 8 30 0 20 8 26-2" />
        </svg>
      </div>
      <blockquote className="inv-quote__text">“{data.quoteText}”</blockquote>
      {data.quoteSource ? <cite className="inv-quote__source">{data.quoteSource}</cite> : null}
    </section>
  );
}
