# Mono labels use the documented Label scale

Written against: `9aef08c` + uncommitted working tree (values re-read 2026-10-30).

## Evidence chain

- Surface: every mono label on the public invitation — cover ticket header and fields, passenger card heads, event stubs, gift heads, departure board, document head, dress code title. `.inv-label` is applied by `components/invitation/cover-gate.tsx`, `components/invitation/sections/{couple,events,gift,countdown}.tsx`, and `components/invitation/invitation-shell.tsx` (document head).
- Problem: `.inv-label` declares `font-size: 0.625rem`, `letter-spacing: 0.16em`, `line-height: 1.4` at `app/(public)/invitation.css:92-94` — the button scale, not the Label token.
- Design evidence: `DESIGN.md` frontmatter `typography.label`: `fontSize: 0.6875rem`, `lineHeight: 1.5`, `letterSpacing: 0.13em`; `DESIGN.md` → Typography → Hierarchy: “Label (400, 0.6875rem, 1.5, 0.13em, uppercase): ticket fields, section metadata, codes, status badges, and table headers.” The 10px/0.16em values belong to the Buttons spec only. At `9aef08c` the base rule matched the Label token; the uncommitted change set altered it without touching `DESIGN.md`.
- Owner: `app/(public)/invitation.css`, `.inv-label` base rule (lines 87–96). The two label overrides — `.inv-document-head .inv-label:last-child` (lines 79–85) and `.inv-board__panel .inv-label` (lines 620–622) — set only truncation/alignment/colour and do not re-declare type.
- Scope and affected surfaces: all `.inv-label` occurrences inside the invitation column and the cover ticket.
- Uncertainty: low. The change may have been an attempt to align labels with the 10px button scale, but no documented exception exists and the two scales are defined separately in `DESIGN.md`.

## Design decision

Restore the documented Label token in the single base rule. Labels return to 11px/0.13em/1.5, distinct from the 10px/0.16em button scale, which is exactly the separation the Hierarchy defines.

## Reuse

- The existing Label token (`DESIGN.md` frontmatter `typography.label`, Hierarchy → Label). No new variable or component.
- Exemplar: the same rule at `9aef08c` (`git show 9aef08c:"app/(public)/invitation.css"`), lines 48–56, which already matched the token.
- Button labels keep their own documented scale in `.inv-button` (10px, 0.16em) and are not affected.

## Changes

1. `app/(public)/invitation.css` — `.inv-label` (lines 87–96)
   - Change: `font-size: 0.625rem` → `0.6875rem`; `letter-spacing: 0.16em` → `0.13em`; `line-height: 1.4` → `1.5`.
   - Preserve: `display: block`, `margin: 0`, `color: var(--c-muted)`, `font-family: var(--font-code)`, `text-transform: uppercase`.
   - Preserve also: the document-head truncation override and the board-panel colour override.
   - Verify: computed font-size is 11px, line-height 16.5px (1.5), and the letter-spacing resolves from 0.13em; every label renders on one line at its current width.

## Scope

- Inherit: all mono labels on the cover ticket and inside the opened document.
- Verify: `.inv-ticket-head` fits “Boarding pass” and “Undangan pribadi” on one row at 390px and 370px ticket width; the four cover fields (`.inv-cover__fields`, 2×2 grid) keep one-line labels; `.inv-document-head` keeps its ellipsis on long date labels; the departure board labels do not collide with their values.
- Exclude: `.inv-button`, `.inv-gift__copy`, `.inv-board__cta`, `.inv-rsvp-jump`, and `.inv-cover__hint`, which use 10px deliberately per the Buttons spec; also exclude `.inv-field__label` (RSVP form, 0.625rem) unless it is later found to be governed by the same token — it is a different owner in the form component and is not part of this change.

## Validation

- Product: open the invitation and scan the cover and every band; labels read as 11px data labels and stay aligned with their values.
- Interface: route `http://localhost:3000/demo-undangan/budi-santoso` at 390×844, 430px viewport, 768×1024, and 1440×900; cover closed and opened states.
- System: confirm the change is confined to the base `.inv-label` rule; no `.inv-label` consumer still computes `0.625rem`. `.inv-field__label` and the button classes keep their current sizes and are out of scope.
- Repository:
  - `npx tsc --noEmit` → 0 errors.
  - `npm run lint` → 0 errors.
  - `rm -rf .next && npm run build` → success. Stop dev before building; never start `next dev` on a built `.next`.

## Stop conditions

- Stop if “Boarding pass” and “Undangan pribadi” no longer fit on one row inside the 370px ticket at 390px viewport, or if any `.inv-cover__fields` label wraps to two lines; report instead of reducing the token again.
- Stop if a component-level rule re-declares label type (none exist at audit time) or if a design decision has superseded the Label token.

## Design documentation

- After acceptance and validation: none. This plan restores an existing documented decision; `DESIGN.md` already states the Label token.
- If a future decision wants labels and buttons on one 10px scale, that is a `DESIGN.md` revision and requires its own decision — do not encode it by reverting this change silently.

## Reconciliation (2026-10-30)

Status: **masih terbuka** — belum diterapkan. Sumber dan render build produksi diperiksa ulang pada 2026-10-30.

- Owner tidak berubah: `.inv-label` tetap di `app/(public)/invitation.css:87-96`, `font-size: 0.625rem` (baris 92), `letter-spacing: 0.16em` (93), `line-height: 1.4` (94). Render 390×844: label terukur `10px / 14px / 1.6px` (mis. "BOARDING PASS", "SALAM HANGAT", "CHECK-IN"), sedangkan token Label di `DESIGN.md` dan padanan yang sudah ada di `app/globals.css` (`.bp-label`, baris 66-73, `0.6875rem / 1.5 / 0.13em`) bernilai 11px. Rencana tetap valid.
- Koreksi bukti pada bagian *Exclude*: kelas-kelas yang dikecualikan **tidak** memakai 10px "per spesifikasi Tombol", melainkan 9px: `.inv-cover__hint` `0.5625rem` (baris 430), `.inv-cover__code` `0.5625rem` (417), `.inv-map__note` (1018), `.inv-rsvp__event-meta` (1263), `.inv-wish__date` (1349), `.inv-form__counter` (1451), `.inv-closing__guest` (1522). Yang benar-benar 10px: `.inv-button` (156), `.inv-quote__source` (512), `.inv-board__date` (679), `.inv-board__cta` (693), `.inv-gift__copy` (1198), `.inv-rsvp__summary-value` (1307), `.inv-field__label` (1367), `.inv-rsvp-jump` (1589). Scope rencana ini **tidak** diubah; koreksi ini hanya mencatat bahwa alasan pengecualiannya perlu dibaca ulang sebagai 9px, bukan 10px.
- Di luar scope ketiga rencana tipografi: mono di bawah token Label yang tidak memakai `.inv-label` — `.inv-ticket-head` `0.5rem` (baris 289) dan `.inv-countdown__label` `0.5rem` (745). Keduanya butuh keputusan tersendiri (apakah Label token berlaku untuk header tiket dan label sel countdown) sebelum ada perubahan.

