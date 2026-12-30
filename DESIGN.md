---
name: Undangan Digital
description: A wedding invitation that arrives as one personal boarding pass per guest — First-Class Rimowa.
colors:
  deep-field: "#0f1e36"
  deep-panel: "#172b4a"
  stamp-teal: "#0f1e36"
  stamp-teal-deep: "#1b3154"
  gold: "#b8965a"
  gold-text: "#7d5e29"
  gold-soft: "rgba(184, 150, 90, 0.1)"
  paper: "#f6f5f1"
  paper-bright: "#ffffff"
  stub: "#efede7"
  ink: "#0f1e36"
  muted: "#58657a"
  rule: "rgba(15, 30, 54, 0.13)"
  rule-strong: "#76808f"
  sage: "#d5bc8d"
  groove: "rgba(15, 30, 54, 0.032)"
  light: "rgba(246, 245, 241, 0.8)"
  rule-light: "rgba(246, 245, 241, 0.18)"
  error: "#b42318"
  error-strong: "#8a1c12"
  error-soft: "#fdf4f3"
  invite-paper: "#f6f5f1"
  invite-surface: "#ffffff"
  invite-ink: "#0f1e36"
  invite-muted: "#58657a"
  invite-gold: "#7d5e29"
  invite-panel: "#0f1e36"
typography:
  display:
    fontFamily: "Cormorant Garamond, Georgia, Times New Roman, serif"
    fontSize: "clamp(3.5rem, 7vw, 6rem)"
    fontWeight: 600
    lineHeight: 0.96
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Plus Jakarta Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "normal"
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Consolas, monospace"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.13em"
  script:
    fontFamily: "Caveat, Segoe Script, Bradley Hand, cursive"
    fontSize: "1.2rem"
    fontWeight: 400
    lineHeight: 1.2
rounded:
  sm: "8px"
  md: "10px"
  lg: "16px"
  xl: "18px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "32px"
  touch: "44px"
components:
  button-primary:
    backgroundColor: "{colors.deep-field}"
    textColor: "{colors.paper-bright}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.stamp-teal-deep}"
    textColor: "{colors.paper-bright}"
  button-gold:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.deep-field}"
    rounded: "{rounded.md}"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "44px"
  field:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
    height: "44px"
  ticket:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "16px 20px"
    width: "430px"
  ticket-stub:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    padding: "16px 20px"
  manifest:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "32px"
---

# Design System: Undangan Digital — Boarding Wedding, First-Class Rimowa

## Overview

**Creative North Star: "The Personal Boarding Pass"**

Undangan Digital treats a wedding invitation as a travel document for one guest, not a decorated greeting card. The couple issues a ticket; the guest recognises their own name, the date, and the way in; the owner reads the same data as a manifest. The interface borrows the physical grammar of a boarding pass — a paper field, a perforated stub, punched notches, two names joined by an italic ampersand, and mono data labels — without borrowing airline branding, flight numbers, QR check-in, or invented seat classes.

The system is now one First-Class Rimowa world across **Landing, Auth, Dashboard, and Public Invitation**. Deep navy (`#0f1e36`) is the travel hall; Rimowa ivory (`#f6f5f1`) with a 12px vertical groove is the paper field; champagne gold (`#b8965a`) is the single accent line — header rules, focus rings on navy, and the top edge of the ticket. Cormorant Garamond gives the couple's names and section titles an engraved voice; Plus Jakarta Sans keeps controls and reading text plain; JetBrains Mono is reserved for data, codes, and labels; Caveat appears only as a handwritten annotation.

**Key Characteristics:**
- A paper ticket on a deep navy field with a 12px Rimowa groove and a thin champagne glow.
- Navy ticket head bar with a 2px champagne rule; perforated stub with left/right notches.
- One action per ticket, stated on the stub; action buttons are 10px rectangles, status chips are 999px pills.
- Data is labelled in mono; names and section titles are set in Cormorant Garamond 600.
- Owner surfaces read as one manifest, built from rules and bands rather than card grids.
- Synthetic demo data is labelled as illustrative; no fake proof, prices, or testimonials.

## Colors

The palette is a physical scene: a dark travel hall, a warm ivory document, and one champagne accent.

### Primary
- **Deep Field** (`#0f1e36`, token `--bp-deep`): the landing, auth, and error field; header bars; the ground the ticket sits on.
- **Deep Panel** (`#172b4a`, token `--bp-deep-2`): elevated navy panels such as the landing close card and active theme pills.
- **Teal Alias** (`--bp-teal` = `#0f1e36`, `--bp-teal-strong` = `#1b3154`): kept as compatible token names for primary action fills and pressed states.

### Secondary
- **Champagne Gold** (`#b8965a`, token `--bp-gold`): 2px accent bars, border hairlines, focus rings on navy, and text/badges on dark surfaces (~6:1 on `#0f1e36`).
- **Gold Text** (`#7d5e29`, token `--bp-gold-text`): the AA-compliant gold for text and links on light surfaces (~5.5:1 on ivory).
- **Gold Soft** (`rgba(184, 150, 90, 0.1)`, token `--bp-gold-soft`): hover tint on ghost buttons and gold badges.
- **Sage** (`#d5bc8d`, token `--bp-sage`): italic emphasis in the display line and quiet contrast text on navy (~9:1 on `#0f1e36`).

### Neutral
- **Paper** (`#f6f5f1`, token `--bp-paper`): Rimowa ivory canvas, ticket stubs, and invitation sheets.
- **Paper Bright** (`#ffffff`, token `--bp-paper-bright`): crisp boarding-card surface, owner panels, and inputs.
- **Stub** (`#efede7`, token `--bp-stub`): tear-off stub and tinted disclosure surfaces.
- **Ink** (`#0f1e36`, token `--bp-ink`): primary text on paper and the navy button ground.
- **Muted** (`#58657a`, token `--bp-muted`): labels, secondary copy, and field hints on paper (~5.9:1 on white).
- **Rule** (`rgba(15, 30, 54, 0.13)`, token `--bp-line`): hairlines and dividers on paper.
- **Rule Strong** (`#76808f`, token `--bp-line-strong`): input strokes and ghost-button borders; 4.0:1 on white and 3.66:1 on ivory (≥ 3:1 field boundary).
- **Groove** (`rgba(15, 30, 54, 0.032)`, token `--bp-groove`): the 12px vertical Rimowa groove on light surfaces.
- **Light** (`rgba(246, 245, 241, 0.8)`, token `--bp-light`) and **Rule Light** (`rgba(246, 245, 241, 0.18)`, token `--bp-line-light`): secondary copy and dividers on navy.
- **Error** (`#b42318`, token `--bp-danger`): form error borders and text; `--bp-danger-soft` (`#fdf4f3`) tints the message background.

### Invitation theme presets

The guest invitation resolves its colours from the theme preset stored in `invitation_settings.design_tokens`. Four presets ship in `lib/invitation/themes.ts`: **First Class** (`editorial-ivory`), **Deep Teal** (`forest-sage`), **Stub Sand** (`terracotta-sunset`), and **Midnight** (`midnight-ink`). Deep Teal remains one of the four guest choices even though the product chrome no longer uses teal.

| Role | First Class | Deep Teal | Stub Sand | Midnight |
| --- | --- | --- | --- | --- |
| Page background | `#f6f5f1` | `#0b2b2b` | `#efe6d6` | `#101418` |
| Surface | `#ffffff` | `#103a39` | `#fffdf8` | `#171d23` |
| Text | `#0f1e36` | `#f8f2e7` | `#2e1d15` | `#eef2f5` |
| Muted | `#58657a` | `#b9d3c6` | `#6f5142` | `#a9b8c3` |
| Accent | `#7d5e29` | `#b9d3c6` | `#a8481f` | `#c9a86a` |

The First Class preset is the reference cover: navy head bar, champagne 2px rule, ivory stub. `components/invitation/theme.tsx` derives `--bw-*` tokens and `lib/invitation/contrast.ts` guarantees AA text contrast and a 3:1 field boundary for every preset, including legacy rows.

### Named Rules
**The Champagne Line Rule.** Champagne gold is a line and a highlight, never a wash. It draws the 2px rule under navy header bars, the focus ring on dark surfaces, the top edge of the complete package card, and the brand dot. For text on light surfaces use `--bp-gold-text` (`#7d5e29`), never `--bp-gold`.

**The Paper Rule.** Every surface that carries reading content is paper or paper-bright. Deep navy belongs to the field around the document, not behind long text.

**The Field Boundary Rule.** Owner fields use Rule Strong. Invitation fields resolve `--c-field-border` from the theme's text and background until the stroke clears 3:1 against the page, card, and field fill.

## Typography

**Display Font:** Cormorant Garamond (with Georgia, Times New Roman, serif) — self-hosted normal and italic at `public/fonts/cormorant-garamond.woff2` / `cormorant-garamond-italic.woff2`.
**Body Font:** Plus Jakarta Sans (with system-ui, -apple-system, Segoe UI, sans-serif) — `public/fonts/plus-jakarta-sans.woff2`.
**Label/Mono Font:** JetBrains Mono (with ui-monospace, SFMono-Regular, Consolas, monospace) — `public/fonts/jetbrains-mono.woff2`.
**Script Font:** Caveat — `public/fonts/caveat-latin-400.woff2`.

All four families are loaded once with `next/font/local` in `app/layout.tsx`. The root `<html lang="id">` exposes `--font-cormorant`, `--font-jakarta`, `--font-jetbrains`, and `--font-caveat`; `app/globals.css` maps them to `--font-display`, `--font-ui`, `--font-code`, and `--font-script`, with system fallbacks. Tailwind's `font-serif`, `font-sans`, and `font-mono` use the same tokens, and the public invitation inherits them. Neither stylesheet declares manual `@font-face` rules. Next.js self-hosts the font files and automatically preloads Cormorant Garamond, Plus Jakarta Sans, and JetBrains Mono; Caveat uses `preload: false`. All four use `display: "swap"`; no Google Fonts import is used.

Normal and italic Cormorant Garamond cover weights 300–700; Plus Jakarta Sans covers 200–800, JetBrains Mono 400–800, and Caveat 400–700. Display headings and names use weight 600. Display headings use `lining-nums`; display counts, KPIs (`.bp-kpi-num`), and prices use `font-variant-numeric: lining-nums tabular-nums` so digits share a baseline and width.

The OG image route (`app/(landing)/opengraph-image.tsx`) still reads `public/fonts/BodoniModa-Regular.ttf` and `IBMPlexMono-Regular.ttf` (SIL OFL, licenses beside them). Both static TTF files are retained because Satori in `next/og` needs them; the OG route does not use the variable WOFF2 stack.

**Character:** Cormorant's fine strokes at weight 600 make the couple's names and section titles feel engraved on a ticket; Plus Jakarta Sans keeps practical copy quiet; JetBrains Mono turns dates, codes, section labels, and counts into data a reader can scan; Caveat adds one handwritten annotation per band.

### Hierarchy
- **Display** (600, clamp(3.5rem, 7vw, 6rem), 0.96, -0.02em): the landing headline only. Italic emphasis is `--bp-sage` at weight 500.
- **Headline** (600, clamp(2.4rem, 4.6vw, 4rem), 1.02, -0.02em): landing section titles. Legal page titles use line-height 1.04.
- **Title** (600, -0.015em): owner page titles and the shared `.bp-display` style (line-height 1.02). Auth titles use clamp(2rem, 7vw, 2.6rem) with line-height 1.05.
- **Section/Card Title** (600, 1.5rem on owner surfaces, -0.01em): dashboard section headings and accordion titles. Landing card headings use line-height 1.15 with tracking -0.01em to -0.015em. Keep small filter-card titles in Plus Jakarta Sans rather than shrinking Cormorant.
- **Ticket Names** (600, clamp(1.95rem, 2.8vw, 2.4rem), 1, -0.015em): names on the landing ticket. Wordmarks use weight 600 and tracking -0.01em.
- **Body** (400, 1rem, 1.6): invitation reading copy, owner descriptions, and form help. Keep prose measures around 42–60ch.
- **Label** (400–700, 0.6875rem, 1.5, 0.13em, uppercase): ticket fields, section metadata, codes, status badges, and table headers.
- **Script** (400, 1.2rem, 1.2, Caveat): one handwritten line per ticket or band — route annotation, board farewell, closing thanks. Never a paragraph and never a control label.

### Named Rules
**The Data-Only Mono Rule.** JetBrains Mono appears only where the content is data, a label, or a ticket control. Never set a paragraph in mono for atmosphere.

**The Section-Head Rule.** A section opens with one centred mono label and the display title beneath it. The label lives only inside `.inv-section__head`; never place a second kicker above a heading, and never above a card title.

**The One Script Rule.** Caveat appears once per band — a route annotation, a board farewell, or a closing thanks. It never sets body copy, labels, or button text.

## Layout

The landing uses a 76rem wrapper, a 0.9fr / 0.72fr hero split, and a 27rem ticket that sits at the right on desktop and stacks beneath the copy below 900px. The auth screens use a 28rem centred column on the navy field, with the form in a boarding-ticket card (navy head strip + 2px champagne rule). The invitation opens as a 430px column centred on the paper field; the field stays visible as two side gutters on desktop, and the column goes full-bleed below 720px. Inside the column every band is separated by a hairline, and cards are 84–100% of the column width. Owner surfaces use a full-width left-aligned layout with a 16–32px inset; the manifest is one bordered document with internal bands.

Spacing follows an 8px rhythm with 16px and 32px steps. Touch controls are 44px high. The landing and invitation use generous vertical space — sections at roughly 2.4–3.6rem vertical padding — while owner tables stay dense.

On mobile, the landing header keeps only the wordmark and "Coba gratis"; the hero facts become a vertical list; the ticket remains full width. The owner tab strip becomes horizontally scrollable and auto-centres the active tab. The guest invitation keeps the 430px column full-bleed, and the cover ticket sits 20px in from each edge.

## Elevation & Depth

Depth is physical, not ambient. The cover ticket and landing specimen are the only large lifts; inside the column, cards carry a short, dense lift that reads as paper lying on paper. Bands, inputs, and tab strips stay flat.

### Shadow Vocabulary
- **ticket-lift** (`0 30px 70px -36px rgba(4, 18, 18, 0.68)`): the landing ticket, private-invitation card, and social ticket.
- **page-lift** (`--bp-shadow`: `0 24px 56px -24px rgba(10, 18, 32, 0.52)`): the auth panel and landing ticket on the navy field.
- **card-lift** (`--bp-card-shadow`: `0 10px 30px rgba(15, 30, 54, 0.055), 0 1px 2px rgba(15, 30, 54, 0.04)`): owner panels, showcase cards, pricing cards, and the privacy card.
- **cover-ticket-lift** (`drop-shadow(0 12px 26px rgba(29, 42, 45, 0.08))`): the guest cover ticket body and stub, each carrying its own share of the lift.
- **wish-lift** (`0 6px 16px rgba(29, 42, 45, 0.06)`): wish cards inside the RSVP band.
- **polaroid-lift** (`0 2px 6px rgba(29, 42, 45, 0.1)`): story frames and gallery polaroids, which also carry a 1.1–1.2° rotation.
- **none**: the invitation column, owner bands, invitation section bands, inputs, and tab strips.

**The Two-Lift Rule.** Only the ticket gets the large lift. Cards inside the column may use the short card lift; a band, an input, or a list row never carries a shadow.

## Shapes

Tickets have 18px corners on desktop and 14px on small screens; cards and panels use 16px. Inputs and small surfaces use 8–10px. **Action buttons are 10px rectangles** (`.bp-button`, matching `.bw-btn` in the public invitation); **status badges and filter chips are 999px pills** (`.bp-badge`, `.bp-chip`, `.lp-theme-pill`) so the eye separates an action from a status. The perforation is a dashed rule with two 9–12.5px circles cut out of the paper edge, so the field or photo behind shows through; the cut is a background gradient or mask, not a border trick. The two names are joined by an italic ampersand over a dotted route line.

Borders are 1px rules; a card may pair a hairline border with the short card lift, never with the wide page lift. Radii stay in the 8–18px range except for pill status controls. There are no geometric masks or decorative clip paths.

## Components

### Buttons
- **Shape:** 10px rectangle, 44px minimum height (36px for `.bp-button--sm` on fine pointers).
- **Primary** (`.bp-button`): navy `#0f1e36` ground with white text; hover `#1b3154`.
- **Ghost** (`.bp-button--ghost`): transparent ground, `--bp-line-strong` stroke, ink text; hover `--bp-gold-soft` fill with `--bp-gold` border.
- **Gold** (`.bp-button--gold`): `#b8965a` ground with `#0f1e36` text, for the single highlight action on navy.
- **Light** (`.bp-button--light`): ivory ground with ink text, used on navy hero and close cards.
- **Ghost Light** (`.bp-button--ghost-light`): transparent ground with ivory text and champagne border, on navy.
- **Danger** (`.bp-button--danger` / `--danger-solid`): `--bp-danger` text or solid fill, AA on white.
- **Disabled:** 55% opacity, not-allowed cursor.
- **Focus:** 2px outline with 3px offset — navy on light surfaces, `--bp-gold` on navy.

### Chips & Badges
- **Style:** 999px pill, mono uppercase 10–11px, 0.12em tracking. Variants: `.bp-badge--gold` (light surface), `.bp-badge--navy`, `.bp-badge--light` (on navy head bars), `.bp-badge--gold-solid`.
- **Use:** RSVP presence choices, owner filter chips, and status marks. Chips never carry an icon plus a label in a decorative tile.
- **Segmented control** (`.bp-seg`): 12px rail with 9px buttons; active button is navy with ivory text.

### Tickets
- **Cover ticket:** a 370px paper ticket centred on the cover photo or navy field: navy head bar with mono labels and a 2px champagne rule, mono "Mempelai" labels over two names, a dotted route line with the italic ampersand, one script annotation, guest block, and four data fields (date, time, venue, seats/event). The stub repeats the dashed perforation, a deterministic barcode, a booking code, the sole "Buka Undangan" action, and one hint line.
- **Landing specimen** (`.lp-ticket`): same grammar with a theme switcher over the four presets; `--lt-*` defaults match First Class (`#f6f5f1`, `#ffffff`, `#0f1e36`, `#58657a`, `#7d5e29`, `#0f1e36`). The head strip uses the preset's ink ground and accent rule.
- **Event ticket:** each event is one card split into a body and an 84px stub. The body carries the flight number micro-label, title, date, time, venue, address, and two actions (map, calendar). The stub carries an event glyph, gate, seats, and a compact barcode.
- **Opened document:** the same paper logic becomes a 430px column with a mono document head and section bands separated by hairlines.
- **Notches:** two 10–12.5px circles cut out of the paper edge at the stub seam; the surface behind shows through.
- **Barcode:** generated deterministically from the invitation/guest slug and the event id, so server and client render identical bars. Decorative only.

### Cards / Containers
- **Manifest:** a single paper-bright panel with a header, a three-cell summary band, a next-action band, and an events band. Internal rules replace nested cards.
- **Boarding ticket card** (`.bp-ticket-card`): white surface, 18px radius, hairline border, card lift. Its `.bp-ticket-head-bar` is a navy strip with the Rimowa groove and a 2px champagne bottom rule; `.bp-perf-divider` draws the dashed seam with notches. Used on 404/error pages, dashboard context cards, and the auth panel.
- **Solari band** (`.bp-solari-band`): navy panel with a light groove and a champagne hairline, for the dark summary bands.
- **Invitation bands:** flat paper sections separated by a 1px accent-at-12% rule; cards inside them carry the short lift.
- **Passenger card:** mono "Penumpang 01" header with the role at the right edge, optional couple photo, display name, script nickname, parents.
- **Departure board:** one dark accent panel with mono label, display title, four countdown cells split by dashed rules, a destination/status band, a ghost calendar action, and one script farewell. Panel ground is the accent darkened 29.5% so surface text clears AA.
- **Owner manager lists:** rows separated by 1px rules; status is a pill; actions sit at the row edge.

### Inputs / Fields
- **Style:** Paper Bright ground, 1px Rule Strong stroke, 10px corners, 44px minimum height, 14px Plus Jakarta Sans.
- **Focus:** 2px navy outline with a 1px offset; the border becomes navy.
- **Error / Disabled:** error copy uses `--bp-danger` / `--bp-danger-strong` on `--bp-danger-soft`; read-only fields use the Stub ground and Muted text.

### Navigation
- **Landing:** mono uppercase links on navy; the "Coba gratis" link is a 10px champagne-outlined button whose hover fills `#b8965a` with navy text. The header sits on a champagne hairline. Below 900px secondary links collapse; below 620px the header keeps the wordmark `Vowed.` and the CTA.
- **Auth:** wordmark `Vowed.` in Cormorant Garamond 600 with a champagne dot; the form sits in a boarding-ticket card whose navy head strip reads "Undangan pribadi / Akses pemilik"; footer link is sage on navy.
- **Owner header:** wordmark `Vowed.` in Cormorant, "Undangan saya" and "Vendor" in Plus Jakarta Sans, 44px hit areas; sign-out is a ghost button on navy.
- **Invitation tabs:** horizontally scrollable strip with mono group labels on desktop (hidden on mobile), active tab as a navy pill; the active tab is scrolled into view.
- **Invitation jump:** a fixed navy RSVP pill at the lower-right after the cover opens; 44px high.

## Motion

Motion is expressed through CSS custom properties and short transitions; the landing uses GSAP + ScrollTrigger (`app/(landing)/landing-motion.tsx`) only for opacity reveals below the fold, and `app/(public)/invitation.css` uses GSAP for the cover tear and boarding pass. Timing tokens: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`; state changes 140–200ms; entrance 400–650ms. Every animation is gated by `prefers-reduced-motion: reduce` — transitions collapse to none and transforms are disabled. No `framer-motion` dependency is used.

## Do's and Don'ts

### Do:
- **Do** keep the cover ticket on the large lift and cards on the short lift; bands stay flat.
- **Do** set names and section titles in Cormorant Garamond 600; set data and labels in JetBrains Mono; reserve Caveat for one annotation per band.
- **Do** keep action buttons 10px and status pills 999px.
- **Do** use 44px targets for every button, input, tab, and chip on touch surfaces.
- **Do** use `--bp-gold` only on navy and `--bp-gold-text` on light surfaces.
- **Do** label illustrative demo data and synthetic ticket values.
- **Do** keep the barcode deterministic from real slugs and ids so hydration never shifts the bars.
- **Do** keep owner surfaces operational: one manifest, clear status, one next action.
- **Do** preserve keyboard focus, native dialog labels, and the guest's one-link path.

### Don't:
- **Don't** use airline logos, flight numbers, QR check-in, seat numbers, or fake classes; the ticket is a wedding document.
- **Don't** reintroduce the old teal field (`#0b2b2b`, `#1f5f58`, `#f8f2e7`) in Landing, Auth, Dashboard, or 404/error pages. Deep Teal lives only inside the guest theme preset.
- **Don't** add a second kicker above a heading, and never place one above a card title.
- **Don't** decorate owner surfaces with gradient text, glass, nested cards, or a hero metric panel.
- **Don't** use JetBrains Mono for paragraphs or long copy; button labels are the one mono exception.
- **Don't** pair the wide page shadow with a 1px border on a flat band.
- **Don't** invent testimonials, prices, attendance numbers, or vendor proof.
