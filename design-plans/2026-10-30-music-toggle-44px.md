# Music toggle meets the 44px control minimum

Written against: `9aef08c` + uncommitted working tree (values re-read 2026-10-30).

## Evidence chain

- Surface: public guest invitation, opened state. `components/invitation/invitation-shell.tsx` renders `<button type="button" class="inv-music">` when `opened && musicEnabled && musicUrl`.
- Problem: `.inv-music` is declared `width: 40px; height: 40px` at `app/(public)/invitation.css:1544-1545`, below the documented minimum for controls.
- Design evidence: `DESIGN.md` → Components → Buttons: “Shape: full pill (999px), 44px minimum height.” `DESIGN.md` → Do’s and Don’ts → Do: “use 44px targets for every button, input, tab, and chip on touch surfaces.” No exception is documented for floating controls.
- Owner: `app/(public)/invitation.css`, rule `.inv-music` (lines 1538–1553).
- Scope and affected surfaces: the single floating music control; its space is already reserved in the document head by `.inv-shell:has(.inv-music) .inv-document-head { padding-right: 4.1rem }` (line 75).
- Uncertainty: none. The size is the only deviation; placement, icon size, and state behaviour already match the system.

## Design decision

Grow the control to 44×44 so the only interactive element over the opened document meets the documented touch target. Keep every other declaration identical: the identity (44px circle, 18px glyph, accent fill) is already the system’s control language.

## Reuse

- 44px control size already used by `.inv-button` (`min-height: 44px`), `.inv-rsvp-jump`, `.inv-choice`, and `.inv-input`.
- Exemplar: `.inv-rsvp-jump` (`app/(public)/invitation.css:1575`) — same fixed placement family, 44px, accent fill, surface text.
- No new token or primitive is required.

## Changes

1. `app/(public)/invitation.css` — `.inv-music` (lines 1538–1553)
   - Change: `width: 40px` → `width: 44px`; `height: 40px` → `height: 44px`.
   - Preserve: `position: fixed`, `top: 14px`, `right: max(14px, calc(50% - 201px))`, `z-index: 30`, `display: grid`, `place-items: center`, the 1px border, `border-radius: 50%`, accent-fill background, surface text colour, `cursor: pointer`, and the existing `box-shadow`.
   - Preserve also: `.inv-music svg { width: 18px; height: 18px }`, the `.is-playing` spin, the focus-visible outline, `aria-pressed`, and the label swap “Putar musik / Jeda musik” in `invitation-shell.tsx`.
   - Verify: computed `width` and `height` are both `44px`; the glyph stays centred; the control’s left edge clears the document head’s content edge and its last (date) label at 390px. The head box itself intentionally extends under the fixed button via its reserved 4.1rem right padding — do not treat that as an overlap.

## Scope

- Inherit: the music toggle only.
- Verify: `.inv-document-head` reserved padding (4.1rem) still clears the control on 390px; the RSVP jump pill at the bottom is unaffected; no horizontal scrollbar appears.
- Exclude: the border-plus-shadow combination on `.inv-music` (separate concern, not part of this change), music autoplay behaviour, and the dashboard audio upload flow.

## Validation

- Product: load `/demo-undangan/budi-santoso`, click **Buka Undangan**, then the toggle appears in the top-right; it plays/pauses on click and `aria-pressed` flips. The control is rendered only after the cover opens (`opened && musicEnabled && musicUrl` in `invitation-shell.tsx`), so loading the page alone is not sufficient.
- Interface: route `http://localhost:3000/demo-undangan/budi-santoso` (guest link) at 390×844 and 1440×900, **after opening the cover**. Measure `getBoundingClientRect()`. Do not compare against `.inv-document-head`'s border box: the fixed button sits inside its reserved `padding-right: 4.1rem` by design, so that comparison is always an overlap. Compare instead `music.left` with the head's content edge, `head.right - parseFloat(getComputedStyle(head).paddingRight)` (expected clearance ≈7.6px at 390px), and confirm the last (date) label is not newly ellipsized: `last.scrollWidth <= last.clientWidth`.
- Fixture (the demo currently has `music_enabled = false` and `music_track_path = null`, so the control never renders): upload a short silent WAV (≤4 MB, `audio/*` — the dashboard enforces `MAX_MUSIC_BYTES = 4 * 1024 * 1024`) to the `invitation-media` bucket at `<invitation_uuid>/music-toggle-check.wav`, using `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` from `.env`. Then set `invitation_settings.music_enabled = true` and `music_track_path = '<invitation_uuid>/music-toggle-check.wav'` for `demo-undangan`. Both are required: `signMusicUrl` (`lib/invitation/load.ts:215-226`) returns `null` unless `enabled` and `path` are set. Using the dashboard theme page to upload and enable music is an equivalent route. After measuring, restore `false`/`null` and delete the storage object.
- System: confirm the 44px value is reused, not a new custom size; no new CSS variable is introduced.
- Repository:
  - `npx tsc --noEmit` → 0 errors.
  - `npm run lint` → 0 errors.
  - `rm -rf .next && npm run build` → success. Stop the dev server before building; never run `next dev` against a built `.next` (Turbopack throws `Module not found: @vercel/turbopack-next/internal/font/google/font`).

## Stop conditions

- Stop if the 44px control overlaps the document head’s content edge (`head.right - paddingRight`) or its last label at 390px, or if that label becomes ellipsized. The reserved 4.1rem must not be widened inside this plan.
- Stop if another rule overrides `.inv-music` dimensions (none exist at audit time) or if the control gains a second instance.

## Design documentation

- After acceptance and validation: none. The 44px minimum is already recorded in `DESIGN.md`; no documentation change is required.

## Reconciliation (2026-10-30)

Status: **masih terbuka** — belum diterapkan. Sumber dan render build produksi diperiksa ulang pada 2026-10-30.

- Owner tidak berubah: `.inv-music` tetap di `app/(public)/invitation.css:1538-1553`, `width: 40px` (baris 1544) dan `height: 40px` (1545). Tidak ada aturan lain yang menimpa dimensinya, dan `.inv-shell:has(.inv-music) .inv-document-head { padding-right: 4.1rem }` (baris 75) masih utuh.
- Bukti render pada audit ini tidak dapat diambil: data demo memiliki `music_enabled = false` dan `music_track_path = null`, sehingga tombol tidak pernah dirender walau sampul sudah dibuka (`document.querySelector('.inv-music')` = `null` pada 390×844). Instruksi fixture di bagian *Validation* karena itu tetap wajib; jangan menggantinya dengan pengukuran tanpa fixture.
- Satu-satunya kontrol tetap yang benar-benar dirender pada audit ini adalah `.inv-rsvp-jump` (`65.9×44` pada 390×844), jadi exemplar 44px di rencana ini tetap terverifikasi.

