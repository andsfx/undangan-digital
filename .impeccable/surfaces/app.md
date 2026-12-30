---
version: 1
slug: "app"
primary_target: "app"
related_targets: []
---

## Scope

Whole product: landing, guest invitation, owner dashboard, auth. Primary user: the couple. Mode: persuade on landing, experience on the invitation, operate on dashboard/auth. Product truth comes from PRODUCT.md.

## Audience and job

The couple needs to send one personal ticket per guest, see who is coming to which event, and moderate wishes without losing the wedding itself. Guests need to recognise their own name, the date, the venue, and one clear way in.

## Chosen direction

**Boarding Pass.** The invitation is a personal travel document for one wedding, not a decorated card. The ticket grammar carries the data the couple already has: guest name, date, venue, event, seats, category. No airline branding, flight numbers, QR check-in, or invented classes.

## Memorable moment

The cover ticket is perforated: the stub carries the guest's name, code, and "Buka undangan"; opening it moves the guest from the ticket into the invitation body, while the owner sees the same data as a manifest.

## Constraints

Preserve server actions, routes, schema, seed data, keyboard flows, dialog semantics, 44px targets, noindex, and no new dependencies. The Unsplash preview photo is illustrative and must be replaced by real photography before production.

## Direction contract

THESIS: A wedding invitation as a personal boarding pass, not a template card; the ticket carries the guest's identity, the wedding's data, and the one action that opens the day.

OWN-WORLD: First-Class Rimowa world: deep navy field (#0f1e36), ivory paper (#f6f5f1), stub (#efede7), champagne accent (#b8965a), ink (#0f1e36), muted (#58657a). Cormorant Garamond display, Plus Jakarta Sans UI, JetBrains Mono for data only. Ticket edge, perforation, punched notches, names joined by a small italic ampersand, manifest rows.

STORY: The couple sees a personal ticket for each guest and a manifest of answers; guests see their own name and a clear way into the invitation, then RSVP per event and leave a wish.

FIRST VIEWPORT: Landing: deep navy field (#0f1e36) with the Rimowa groove, a quiet wordmark, one editorial headline at left in Cormorant Garamond, a full ivory ticket at right with the couple's names, an italic ampersand, date, venue, event, seats, and a paper stub; primary action "Buka contoh undangan" on the stub. Invitation: the guest's ticket centered on the photo field. Dashboard: the manifest as the first object, not a card grid.

FORM: Boarding Pass, chosen from the seven grounded directions, index 4, seed key e866e6cb.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
