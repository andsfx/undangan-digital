---
name: Undangan Digital
description: A wedding invitation that arrives as one personal boarding pass per guest.
colors:
  deep-field: "#0b2b2b"
  deep-panel: "#103a39"
  stamp-teal: "#1f5f58"
  stamp-teal-deep: "#174a45"
  paper: "#f8f2e7"
  paper-bright: "#fffdf8"
  stub: "#efe6d6"
  ink: "#14231f"
  muted: "#53615a"
  rule: "#d7ccba"
  rule-strong: "#91826d"
  sage: "#b9d3c6"
  error: "#b3261e"
  invite-paper: "#f3ede2"
  invite-surface: "#fffcf6"
  invite-ink: "#1d2a2d"
  invite-muted: "#7d827e"
  invite-teal: "#1f5a60"
  invite-gutter: "#e6dccb"
  invite-panel: "#163f44"
typography:
  display:
    fontFamily: "Bodoni Moda, Georgia, serif"
    fontSize: "clamp(3.5rem, 7vw, 6rem)"
    fontWeight: 400
    lineHeight: 0.92
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Public Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "normal"
  label:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.13em"
  script:
    fontFamily: "Caveat, Segoe Script, cursive"
    fontSize: "1.2rem"
    fontWeight: 400
    lineHeight: 1.2
rounded:
  sm: "8px"
  md: "14px"
  lg: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "32px"
  touch: "44px"
components:
  button-primary:
    backgroundColor: "{colors.stamp-teal}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  field:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    height: "44px"
  ticket:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "16px 20px"
    width: "430px"
  ticket-stub:
    backgroundColor: "{colors.stub}"
    textColor: "{colors.ink}"
    padding: "16px 20px"
  manifest:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "32px"
---

# Design System: Undangan Digital

## Overview

**Creative North Star: "The Personal Boarding Pass"**

Undangan Digital treats a wedding invitation as a travel document for one guest, not a decorated greeting card. The couple issues a ticket; the guest recognises their own name, the date, and the way in; the owner reads the same data as a manifest. The interface borrows the physical grammar of a boarding pass — a paper field, a perforated stub, punched notches, two names joined by an italic ampersand, and mono data labels — without borrowing airline branding, flight numbers, QR check-in, or invented seat classes.

The system is calm and exact. Deep teal is the room; warm paper is the object; the only saturated mark is the action. Owner surfaces are working documents: they use the same paper, rules, and mono labels as the guest ticket, but they never become a marketing page. Bodoni Moda gives the couple's names and section titles a engraved, intimate voice; Public Sans keeps controls and reading text plain; IBM Plex Mono is reserved for data, codes, and labels.

**Key Characteristics:**
- A paper ticket on a deep teal field, with a perforated stub and notch punches.
- One action per ticket, stated on the stub.
- Data is labelled in mono; names and section titles are set in Bodoni.
- Owner surfaces read as one manifest, built from rules and bands rather than card grids.
- Synthetic demo data is labelled as illustrative; no fake proof, prices, or testimonials.

## Colors

The palette is a physical scene: a dark travel hall, a warm paper document, and one teal stamp.

### Primary
- **Deep Field** (#0b2b2b): the landing and invitation field; the ground the ticket sits on.
- **Deep Panel** (#103a39): the second teal plane used for the landing close card.

### Secondary
- **Stamp Teal** (#1f5f58): primary buttons, active states, status marks, and the single action on a ticket. Its deep variant (#174a45) is available for pressed states.

### Tertiary
- **Sage** (#b9d3c6): focus rings and quiet contrast text on deep teal; italic emphasis inside the display line.
- **Paper** (#f8f2e7): the ticket body and the invitation sheet.
- **Stub** (#efe6d6): the tear-off stub and tinted disclosure surfaces.

### Neutral
- **Ink** (#14231f): primary text on paper and the deep-button ground.
- **Muted** (#53615a): labels, secondary copy, and field hints on paper.
- **Rule** (#d7ccba): hairlines and dividers on paper.
- **Rule Strong** (#91826d): input strokes and ghost-button borders; 3.35:1 on paper and 3.68:1 on paper-bright.
- **Paper Bright** (#fffdf8): the lightest document surface, used for owner panels and inputs.
- **Error** (#b3261e): form error borders and the tinted error field; error copy stays in Ink so it reads on every theme.

### Invitation theme — Paper Teal

The guest invitation resolves its colours from the theme preset stored in `invitation_settings.design_tokens` (preset `editorial-ivory`, label "Paper Teal"), not from the owner palette above. The values are the measured colours of the boarding-pass reference this surface is cloned from:

| Role | Value | Owner |
| --- | --- | --- |
| Page and side gutter | `#e6dccb` | `.inv-shell` (`THEME_SHELL` in `lib/invitation/themes.ts`) |
| Column background | `#f3ede2` | token `colors.bg` |
| Ticket, card and field surface | `#fffcf6` | token `colors.surface` |
| Heading and body text | `#1d2a2d` | token `colors.text` |
| Muted labels, hints and codes | `#7d827e` — the opaque equivalent of ink at 55% over the column | token `colors.muted` |
| Accent, primary button ground, selected chip | `#1f5a60` | token `colors.accent` |
| Hairlines and solid rules | accent at 12% | `color-mix(in srgb, var(--c-accent) 12%, transparent)` |
| Dashed dividers and perforations | accent at 18–50% | `color-mix` at the matching alpha |
| Departure board ground | `#163f44` — accent darkened 29.5% | `.inv-board__panel` |
| Board text | `#fffcf6`; secondary labels derive as surface mixed 26% toward accent | `.inv-board__panel` |
| Barcodes | `#1d2a2d` | `.inv-barcode` |

The clone maps a dark cover to a paper document: its cover is a dark teal photograph and its column is the paper (`#f3ede2`). Our cover takes the cover role, not the column role: when an invitation has no cover photo the field uses the board's dark accent ground — `color-mix(in srgb, var(--c-accent-fill), #000 29.5%)`, `#163f44` for the Paper Teal accent — so the paper ticket still reads as a document on a dark field. The document below stays the paper column. The scrim is drawn only over a photo (`:has(.inv-cover__image)`); on the dark field it is unnecessary.

### Named Rules
**The One Stamp Rule.** Teal is an action and status colour, not a decorative wash. It covers the primary button, the active tab, and the status pill; it does not tint whole cards.

**The Paper Rule.** Every surface that carries reading content is paper or paper-bright. Deep teal belongs to the field around the document, not behind long text.

**The Field Boundary Rule.** Owner fields use Rule Strong. Invitation fields resolve `--c-field-border` from the theme's text and background until the stroke clears 3:1 against the page, card, and field fill.

## Typography

**Display Font:** Bodoni Moda (with Georgia, Times New Roman, serif)
**Body Font:** Public Sans (with system-ui, -apple-system, Segoe UI, sans-serif)
**Label/Mono Font:** IBM Plex Mono (with ui-monospace, SFMono-Regular, Consolas, monospace)

**Character:** Bodoni's high contrast makes the couple's names feel engraved on a ticket; Public Sans keeps the practical copy quiet; Plex Mono turns dates, codes, section labels, and counts into data a reader can scan.

Bodoni Moda and IBM Plex Mono are self-hosted through `next/font` for the app. Caveat is self-hosted as `public/fonts/caveat-latin-400.woff2` (SIL OFL, license beside it) and appears only in handwritten annotations: the cover route, the departure board, and the closing. The OG image route uses two Latin subsets generated from Google Fonts under the SIL Open Font License: `public/fonts/BodoniModa-Regular.ttf` (26 KB) and `public/fonts/IBMPlexMono-Regular.ttf` (23 KB), with licenses beside them. These are the only raster-facing font assets.

### Hierarchy
- **Display** (400, clamp(3.5rem, 7vw, 6rem), 0.92, -0.04em): the landing headline only.
- **Headline** (400, clamp(2.4rem, 4.6vw, 4rem), 0.98, -0.035em): landing section titles.
- **Title** (400, clamp(1.85rem, 4.4vw, 2.6rem), 1, -0.03em): invitation section titles and owner manifest titles.
- **Body** (400, 1rem, 1.6): invitation reading copy, owner descriptions, and form help. Keep prose measures around 42–60ch.
- **Label** (400, 0.6875rem, 1.5, 0.13em, uppercase): ticket fields, section metadata, codes, status badges, and table headers.
- **Script** (400, 1.2rem, 1.2, Caveat): one handwritten line per ticket or band — route annotation, board farewell, closing thanks. Never a paragraph and never a control label.

### Named Rules
**The Data-Only Mono Rule.** IBM Plex Mono appears only where the content is data, a label, or a ticket control. Never set a paragraph in mono for atmosphere.

**The Section-Head Rule.** A section opens with one centred mono label and the display title beneath it. The label lives only inside `.inv-section__head`; never place a second kicker above a heading, and never above a card title.

**The One Script Rule.** Caveat appears once per band — a route annotation, a board farewell, or a closing thanks. It never sets body copy, labels, or button text.

## Layout

The landing uses a 76rem wrapper, a 0.9fr / 0.72fr hero split, and a 27rem ticket that sits at the right on desktop and stacks beneath the copy below 900px. The invitation opens as a 430px column centred on the paper field; the field stays visible as two side gutters on desktop, and the column goes full-bleed below 720px. Inside the column every band is separated by a hairline, and cards are 84–100% of the column width. Owner surfaces use a 64rem wrapper with a 16–32px inset; the manifest is one bordered document with internal bands.

Spacing follows an 8px rhythm with 16px and 32px steps. Touch controls are 44px high. The landing and invitation use generous vertical space — sections at roughly 2.4–3.6rem vertical padding — while owner tables stay dense.

On mobile, the landing header keeps only the wordmark and "Buat undangan"; the hero facts become a vertical list; the ticket remains full width. The owner tab strip becomes horizontally scrollable and auto-centres the active tab. The guest invitation keeps the 430px column full-bleed, and the cover ticket sits 20px in from each edge.

## Elevation & Depth

Depth is physical, not ambient. The cover ticket is the only large lift; inside the column, cards carry a short, dense lift that reads as paper lying on paper. Bands, inputs, and tab strips stay flat.

### Shadow Vocabulary
- **ticket-lift** (`0 30px 70px -36px rgba(4, 18, 18, 0.68)`): the landing ticket, private-invitation card, and social ticket.
- **cover-ticket-lift** (`drop-shadow(0 12px 26px rgba(29, 42, 45, 0.08))`): the guest cover ticket body and stub, each carrying its own share of the lift.
- **card-lift** (`0 12px 26px rgba(29, 42, 45, 0.08)`): passenger cards, event tickets, location cards, and gift cards inside the invitation column.
- **wish-lift** (`0 6px 16px rgba(29, 42, 45, 0.06)`): wish cards inside the RSVP band.
- **polaroid-lift** (`0 2px 6px rgba(29, 42, 45, 0.1)`): story frames and gallery polaroids, which also carry a 1.1–1.2° rotation.
- **none**: the invitation column, owner panels, invitation section bands, inputs, and tab strips.

**The Two-Lift Rule.** Only the cover ticket gets the large lift. Cards inside the column may use the short card lift; a band, an input, or a list row never carries a shadow.

## Shapes

Tickets have 16px corners on desktop and 14px on small screens. Inputs and small surfaces use 8–10px. Actions, status pills, and filter chips are full pills (999px). The perforation is a 1px dashed rule with two 9–12.5px circles cut out of the paper edge, so the field or photo behind shows through; the cut is a background gradient, not a mask. The two names are joined by a script ampersand over a dotted route line.

Borders are 1px rules, never a border plus a shadow on the same surface. Radii stay in the 8–16px range except for pill controls. There are no geometric masks or decorative clip paths.

## Components

### Buttons
- **Shape:** full pill (999px), 44px minimum height.
- **Primary:** accent-fill ground with surface text; 18px horizontal padding; 10px IBM Plex Mono, 0.16em tracking, uppercase.
- **Hover / Focus:** primary darkens by 10% brightness; focus is a 2px accent outline with 3px offset.
- **Ghost:** transparent ground, accent stroke at 55% opacity, accent text; hover keeps the transparent ground and strengthens the stroke.
- **Disabled:** 55% opacity, not-allowed cursor.

### Chips
- **Style:** 44px pill with a 1px rule stroke and Ink text; selected state uses the invitation's accent as ground with the surface colour as text.
- **Use:** RSVP presence choices, owner filter chips, and status marks. Chips never carry an icon plus a label in a decorative tile.

### Tickets
- **Cover ticket:** a 370px paper ticket centred on the cover photo: mono header, mono "Mempelai" labels over two names, a dotted route line with the script ampersand, one script annotation, guest block, and four data fields (date, time, venue, seats/event). The stub repeats the dashed perforation, a deterministic barcode, a booking code, the sole "Buka Undangan" action, and one hint line.
- **Event ticket:** each event is one card split into a body and an 84px stub. The body carries the flight number micro-label, title, date, time, venue, address, and two actions (map, calendar). The stub carries an event glyph, gate, seats, and a compact barcode.
- **Opened document:** the same paper logic becomes a 430px column with a mono document head and section bands separated by hairlines.
- **Notches:** two 12.5px circles cut out of the paper edge at the stub seam; the surface behind shows through.
- **Barcode:** generated deterministically from the invitation/guest slug and the event id, so server and client render identical bars. Decorative only.

### Cards / Containers
- **Manifest:** a single paper-bright panel with a header, a three-cell summary band, a next-action band, and an events band. Internal rules replace nested cards.
- **Invitation bands:** flat paper sections separated by a 1px accent-at-12% rule; cards inside them carry the short lift.
- **Passenger card:** mono "Penumpang 01" header with the role at the right edge, optional couple photo, display name, script nickname, parents.
- **Departure board:** one dark accent panel with mono label, display title, four countdown cells split by dashed rules, a destination/status band, a ghost calendar action, and one script farewell. Panel ground is the accent darkened 29.5% (`#163f44` for the Paper Teal theme) so surface text clears AA.
- **Owner manager lists:** rows separated by 1px rules; status is a pill; actions sit at the row edge.

### Inputs / Fields
- **Style:** Paper Bright ground, 1px Rule Strong stroke, 8px corners, 44px minimum height, 14px Public Sans.
- **Focus:** 2px teal outline with a 1px offset; the border becomes teal.
- **Error / Disabled:** inline error text in red-700 on light surfaces; read-only fields use the Stub ground and Muted text.

### Navigation
- **Landing:** mono uppercase links on deep teal; the "Buat undangan" link is a pill outline. The header collapses to the wordmark and the pill below 620px.
- **Owner header:** wordmark in Bodoni, "Undangan saya" and "Vendor" in Public Sans, 44px hit areas; sign-out is a ghost pill.
- **Invitation tabs:** horizontally scrollable strip with mono group labels on desktop (hidden on mobile), active tab as a teal pill; the active tab is scrolled into view.
- **Invitation jump:** a fixed teal RSVP pill at the lower-right after the cover opens; 44px high.

## Do's and Don'ts

### Do:
- **Do** keep the cover ticket on the large lift and cards on the short lift; bands stay flat.
- **Do** set names and section titles in Bodoni Moda; set data and labels in IBM Plex Mono; reserve Caveat for one annotation per band.
- **Do** use 44px targets for every button, input, tab, and chip on touch surfaces.
- **Do** label illustrative demo data and synthetic ticket values.
- **Do** keep the barcode deterministic from real slugs and ids so hydration never shifts the bars.
- **Do** keep owner surfaces operational: one manifest, clear status, one next action.
- **Do** preserve keyboard focus, native dialog labels, and the guest's one-link path.

### Don't:
- **Don't** use airline logos, flight numbers, QR check-in, seat numbers, or fake classes; the ticket is a wedding document.
- **Don't** add a second kicker above a heading, and never place one above a card title.
- **Don't** decorate owner surfaces with gradient text, glass, nested cards, or a hero metric panel.
- **Don't** use IBM Plex Mono for paragraphs or long copy; button labels are the one mono exception.
- **Don't** use a 1px border and a wide shadow on the same surface.
- **Don't** invent testimonials, prices, attendance numbers, or vendor proof.
