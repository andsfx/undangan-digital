# Section titles use the documented Title scale

Written against: `9aef08c` + uncommitted working tree (values re-read 2026-10-30).

## Evidence chain

- Surface: the eight invitation section heads that render `<h2 class="inv-section__title">` — `components/invitation/sections/{couple,events,gallery,gift,live-stream,location,rsvp,story}.tsx`, composed by `components/invitation/sections/index.tsx`.
- Problem: `.inv-section__title` declares `font-size: clamp(1.8rem, 7vw, 2.1rem)` and `line-height: 1.1` at `app/(public)/invitation.css:128,131`. On desktop the cap is 33.6px instead of the documented 41.6px, and the curve is steeper (`7vw` versus `4.4vw`).
- Design evidence: `DESIGN.md` → Typography → Hierarchy: “Title (400, clamp(1.85rem, 4.4vw, 2.6rem), 1, -0.03em): invitation section titles and owner manifest titles.” At `9aef08c` the rule matched the token exactly (`clamp(1.85rem, 4.4vw, 2.6rem)`, `line-height: 1`); the uncommitted change set altered the CSS without touching `DESIGN.md`.
- Owner: `app/(public)/invitation.css`, rule `.inv-section__title` (lines 123–133).
- Scope and affected surfaces: all eight section titles rendered inside the 430px invitation column. `.inv-board__title`, `.inv-event__title`, `.inv-passenger__name`, and `.inv-section__lead` are different owners and are not affected.
- Uncertainty: the smaller scale may have been an intentional tuning for the 430px column during the boarding-pass port. The contract was not updated, so this plan restores the token; if the smaller scale is in fact intended, the correct correction is a documented revision of the Title token instead (see Stop conditions).

## Design decision

Restore the documented Title token so invitation section titles and the owner manifest share one scale. This resolves the root problem — the surface drifted from its governing typography decision — without inventing a new scale for the narrow column.

## Reuse

- The existing Title token in `DESIGN.md` (Typography → Hierarchy). No new variable or component is introduced.
- Exemplar: the same rule at `9aef08c` (`git show 9aef08c:"app/(public)/invitation.css"`), which already matched the token.
- The head composition (`.inv-section__head`, gap `0.45rem`, margin `1.5rem`) and `text-wrap: balance` already exist and stay.

## Changes

1. `app/(public)/invitation.css` — `.inv-section__title` (lines 123–133)
   - Change: `font-size: clamp(1.8rem, 7vw, 2.1rem)` → `font-size: clamp(1.85rem, 4.4vw, 2.6rem)`; `line-height: 1.1` → `line-height: 1`.
   - Preserve: `margin: 0`, `color: var(--c-text)`, `font-family: var(--f-display)`, `font-weight: 400`, `letter-spacing: -0.03em` (already conforms), and `text-wrap: balance`.
   - Verify: computed font-size is 29.6px at 390px viewport (clamp minimum), ~33.8px at 768px, and 41.6px at ≥945px; computed line-height equals font-size; no title overflows the 430px column and `document.documentElement.scrollWidth === clientWidth`.

## Scope

- Inherit: the eight section heads (couple, events, gallery, gift, live-stream, location, rsvp, story).
- Verify: the longest strings — “Jadwal keberangkatan” and “Konfirmasi kehadiran” — wrap within the column at 430px and do not clip; `.inv-section__lead` keeps its spacing beneath the taller title; the RSVP section, which has the longest title plus a lead, stays balanced.
- Exclude: `.inv-board__title` (departure board), `.inv-event__title` (event card), `.inv-passenger__name` (passenger card), the landing page, and the owner dashboard.

## Validation

- Product: open the invitation and scroll every band; section titles render at the documented sizes and hierarchy.
- Interface: route `http://localhost:3000/demo-undangan/budi-santoso` at 390×844, 430px viewport, 768×1024, and 1440×900. Check the opened document; also check the cover is unaffected.
- System: confirm the value comes from the single `.inv-section__title` rule and no media query overrides it (none exist at audit time).
- Repository:
  - `npx tsc --noEmit` → 0 errors.
  - `npm run lint` → 0 errors.
  - `rm -rf .next && npm run build` → success. Stop dev before building; never start `next dev` on a built `.next`.

## Stop conditions

- Stop if the 2.6rem cap pushes the longest title beyond two lines or overflows the 430px column; that means the token itself is wrong for the column and requires a documented `DESIGN.md` revision, not a silent CSS override.
- Stop if `.inv-section__title` gains additional declarations or overrides before execution, or if a design decision has been recorded that supersedes the Title token.

## Design documentation

- After acceptance and validation: none. This plan restores an existing documented decision; `DESIGN.md` already states the Title scale.
- If the stop condition is triggered, record the revised Title token in `DESIGN.md` (Typography → Hierarchy and frontmatter if a token is added) as a separate decision before changing code.

## Reconciliation (2026-10-30)

Status: **masih terbuka** — belum diterapkan. Sumber dan render build produksi diperiksa ulang pada 2026-10-30.

- Owner tidak berubah, hanya bergeser satu baris: `.inv-section__title` kini di `app/(public)/invitation.css:124-133`, `font-size: clamp(1.8rem, 7vw, 2.1rem)` (baris 128), `line-height: 1.1` (131), `letter-spacing: -0.03em` (130) — masih menyimpang dari token Title `clamp(1.85rem, 4.4vw, 2.6rem) / 1 / -0.03em`.
- Bukti render baru (390×844, hanya batas minimum clamp yang aktif): computed `28.8px / 31.68px`, sedangkan token memberi `29.6px` pada viewport yang sama; selisih cap desktop tetap seperti tercatat (33.6px vs 41.6px). Pada data demo hanya enam owner yang benar-benar dirender (couple, events, location, gallery, gift, rsvp — story tanpa media dan live stream nonaktif), semuanya dari aturan yang sama; cakupan komponen "delapan section" tetap akurat di tingkat sumber.
- Tidak ada media query baru yang menimpa `.inv-section__title`; `text-wrap: balance` tetap ada. Rencana tetap valid tanpa perubahan isi.

