import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { slugifyGuestName } from "../lib/dashboard/guest-utils";
import { validateSlug } from "../lib/dashboard/slug";
import { isRsvpClosed } from "../lib/invitation/deadline";
import { buildIcsContent } from "../lib/invitation/format";
import { guestDisplayName } from "../lib/invitation/guest-name";

describe("isRsvpClosed", () => {
  it("tetap terbuka pada hari deadline di Asia/Jakarta dan tutup keesokan harinya", () => {
    // 2027-01-25 23:30 WIB == 2027-01-25T16:30:00Z
    assert.equal(isRsvpClosed("2027-01-25", new Date("2027-01-25T16:30:00Z")), false);
    // 2027-01-26 00:05 WIB == 2027-01-25T17:05:00Z
    assert.equal(isRsvpClosed("2027-01-25", new Date("2027-01-25T17:05:00Z")), true);
  });

  it("terbuka jika deadline null", () => {
    assert.equal(isRsvpClosed(null, new Date("2027-01-25T17:05:00Z")), false);
  });
});

describe("validateSlug", () => {
  it("menerima slug valid dan menolak reserved routes", () => {
    assert.equal(validateSlug("rangga-ayu-2027"), null);
    assert.notEqual(validateSlug("dashboard"), null);
    assert.notEqual(validateSlug("update-password"), null);
    assert.notEqual(validateSlug("preview"), null);
    assert.notEqual(validateSlug("-awal"), null);
    assert.notEqual(validateSlug("ab"), null);
  });
});

describe("guestDisplayName & slugifyGuestName", () => {
  it("memformat gelar tamu dan membuat slug bersih", () => {
    assert.equal(guestDisplayName("bapak", "Budi Santoso"), "Bapak Budi Santoso");
    assert.equal(guestDisplayName("tanpa_gelar", "Budi Santoso"), "Budi Santoso");
    assert.equal(slugifyGuestName("Dr. Budi Santoso, S.T."), "dr-budi-santoso-s-t");
  });
});

describe("buildIcsContent", () => {
  it("menghasilkan file iCalendar RFC 5545 yang valid", () => {
    const ics = buildIcsContent({
      id: "evt-1",
      title: "Akad Nikah, Rangga & Ayu",
      startsAt: "2027-01-29T01:00:00.000Z",
      endsAt: "2027-01-29T03:00:00.000Z",
      venueName: "Balai Kartini",
      address: "Jakarta Selatan",
    });
    assert.ok(ics.includes("BEGIN:VCALENDAR"));
    assert.ok(ics.includes("DTSTART:20270129T010000Z"));
    assert.ok(ics.includes("DTEND:20270129T030000Z"));
    assert.ok(ics.includes("SUMMARY:Akad Nikah\\, Rangga & Ayu"));
    assert.ok(ics.includes("LOCATION:Balai Kartini\\, Jakarta Selatan"));
    assert.ok(ics.includes("END:VCALENDAR"));
  });
});
