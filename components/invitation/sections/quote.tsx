import { ksuAnim } from "@/lib/invitation/flight";
import type { InvitationPageData } from "@/lib/invitation/types";

export function QuoteSection({ data }: { data: InvitationPageData }) {
  if (!data.quoteText) return null;

  return (
    <section className="bw-section-wrap" id="quote" data-section="quote">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>02</strong>/<span>IN-FLIGHT MANIFESTO</span>
          </span>
          <span className="bw-sec-meta">FIRST CLASS • CABIN NOTE</span>
        </div>

        <div className="bw-card bw-quote-card">
          <div className="bw-quote-ornament" aria-hidden="true" {...ksuAnim("zoom-in", 100)}>
            <span className="bw-quote-line" />
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
            <span className="bw-quote-line" />
          </div>

          <blockquote className="bw-serif bw-quote-text" {...ksuAnim("fade-up", 200)}>
            “{data.quoteText}”
          </blockquote>

          {data.quoteSource ? (
            <cite className="bw-mono bw-quote-source" {...ksuAnim("fade-up", 260)}>
              — {data.quoteSource} —
            </cite>
          ) : null}
        </div>
      </div>
    </section>
  );
}
