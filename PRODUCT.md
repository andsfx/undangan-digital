# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary:** the couple getting married — owner and editor roles. They build the invitation, import and share a personal link to every guest, watch RSVP answers, moderate wishes, and adjust the public page. They work from a phone between other wedding tasks and from a desktop when doing a longer pass.

**Secondary:** a committee member with the viewer role, who needs the guest and RSVP picture without changing content.

**Platform operator:** a global superadmin listed in `platform_admins` who manages every invitation (status, soft-delete/restore) and appoints or revokes other superadmins from `/dashboard/admin`, without being a member of those invitations.

**Guests:** invited visitors who open one personal link, read the invitation, and answer RSVP without creating an account.

## Product Purpose

A wedding invitation that feels like the couple, not a template. The first use is the owners' own wedding on 29 January 2027, with a hard target of going live on 1 January 2027. The same architecture is intended to become a product for other couples.

Success for the first event: 150 invitations shared in under 45 minutes, and an accurate attendance number by H-3 for catering and seating.

## Positioning

The invitation is the front door to a wedding vendor directory already assembled for Bekasi and surrounding areas. The couple gets a personal invitation and a private vendor research tool in the same place, rather than a template marketplace with a separate vendor search.

Privacy and a personal link per guest are defaults, not premium features. Guests never need an account.

## Operating Context

- Wedding date: 29 January 2027; public launch target: 1 January 2027.
- Two events: akad and resepsi, with independent venues and times.
- 150 guests; manual entry and CSV import are sufficient.
- Sharing happens through one-click WhatsApp links, one guest at a time. There is no automated blast and no WhatsApp API.
- The vendor directory is internal to the dashboard; guests never see it.
- All guest-facing copy is Indonesian. The product is not multilingual.
- Times are stored in UTC and entered/displayed in Asia/Jakarta.
- The demo fixture uses fictional couple "Rangga & Ayu" and guest names; it is not real customer evidence.

## Capabilities and Constraints

- Next.js 16 App Router + TypeScript, Supabase Postgres/Auth/Storage, Prisma for schema and migrations, Tailwind v4.
- Multi-tenant from the start: users → invitations → guests, with owner/editor/viewer membership.
- Invitations have tokenised themes, section order and visibility, two events, gifts, media, music, RSVP deadline, dress code, and optional live streaming.
- Guest links use `/{invitation}/{guest}`. RSVP is per guest and per event, and re-submitting updates the same row.
- RSVP, wishes, and views are written through server routes with slug validation; the service-role key never reaches the browser.
- Invitation pages are `noindex`; music starts only after "Buka Undangan"; maps load lazily.
- Upload caps are 4 MB per file because Vercel Functions reject larger request bodies before actions run.
- The vendor directory contains 581 seeded rows (543 Weddingku + 38 Instagram) and is dashboard-only.
- The landing page presents two plans: Draf Gratis (`Rp0`) and Paket Lengkap (`Rp79.000` one-time payment, activated manually by an admin). Automatic payment is out of scope; the Paket Lengkap CTA routes the owner to the admin activation flow.
- Explicitly out of scope: QR check-in, guest book, table seating, welcome screen, photobooth, automatic payments, multilingual invitations, AI-written wishes, public vendor directory, automated WhatsApp blast.
- The database schema is fixed at 16 tables (including `invitation_invites` and `platform_admins`); new tables or columns require an explicit product decision.

## Brand Commitments

- Product name: **Vowed**, at `vowed.web.id`.
- Confirmed visual direction for the 2026 whole-product redesign: **Boarding Pass** — one personal ticket per guest, a deep navy field (#0f1e36), an ivory paper ticket (#f6f5f1) with a champagne accent (#b8965a) and a perforated stub, mono data labels, and a manifest on owner surfaces. The original editorial elegance remains the invitation's manner, not the surface structure. Design values live in tokens, not hardcoded per page.
- The 2026 whole-product redesign is explicitly allowed to be more expressive than the earlier neutral dashboard. Task clarity and operational speed still outrank decoration on owner surfaces.
- The invitation is intimate and paper-like; the owner product is a working tool. They may share a family of type, colour, and material, but the dashboard must not become a marketing page.
- Voice: calm, specific, honest about consequences. Copy names what happened and what to do next; no hype, invented proof, or fake urgency.

## Evidence on Hand

- Source-of-truth documents in `D:/Andy/Obsidian/andy/Projects/Undangan Digital/`: `README.md`, `Brief - Visi dan Misi.md`, `Skema Database.md`, `Spesifikasi Build.md`, `PRD - Undangan Nikah Online.md`.
- 581-row vendor seed at `prisma/data/vendors_seed.csv`; vendor metadata is real scraped material, not invented testimonials.
- Demo fixture `demo-undangan` with fictional couple and guests for evaluation.
- No real couple photographs, real customer stories, testimonials, press, or benchmark data are available. Do not fabricate them.
- Media rows in the demo have no Storage objects; gallery visuals are not evidence of finished photography.

## Product Principles

1. **The guest's first ten seconds carry the event.** Name, date, and the way in are legible before anything else; beauty must not delay the invitation.
2. **Accurate attendance beats decorative data.** RSVP is per guest and per event; a row counts only when a real guest answered.
3. **One personal link, one clear next action.** Sharing and RSVP should take fewer decisions than the couple expects, never more.
4. **Privacy is the default.** No public discovery, no guest account, no raw IP, noindex everywhere a guest might land.
5. **Operate from evidence, not memory.** The owner dashboard shows what is waiting, what changed, and the next useful action.

## Accessibility & Inclusion

- Text contrast at least 4.5:1 for normal text and 3:1 for large text.
- Interactive targets at least 44×44 px on touch surfaces.
- Every flow must work keyboard-only with visible focus.
- Native dialog semantics and labelled controls; errors name the problem and the recovery.
- No time-limited action without a clear deadline and an alternative path.

## Open Decisions

- Whether public self-serve registration becomes a paid product, and how Paket Lengkap activation scales beyond manual admin action.
- Payment provider and automatic plan enforcement are not built.
- Real couple photography and real vendor recommendations are still missing.
- The WhatsApp message template is currently stored per browser because the schema has no settings column for it.
