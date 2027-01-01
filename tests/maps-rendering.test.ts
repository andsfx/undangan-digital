import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LazyMap } from "../components/invitation/lazy-map";
import { EventsSection } from "../components/invitation/sections/events";
import { LocationSection } from "../components/invitation/sections/location";
import { defaultDesignTokens, type EventData, type InvitationPageData } from "../lib/invitation/types";

const event: EventData = {
  id: "resepsi", kind: "resepsi", title: "Resepsi",
  startsAt: "2030-03-04T04:00:00Z", endsAt: null,
  venueName: "Gedung Pernikahan", address: "Jalan Kenangan 10, Jakarta",
  mapsUrl: null, mapsLat: -7.9876, mapsLng: 110.4321,
};

function render(changes: Partial<EventData>) {
  const selected = { ...event, ...changes };
  const data: InvitationPageData = {
    id: "undangan", slug: "undangan", groomNickname: "Ardi", brideNickname: "Dina",
    groomFullName: null, brideFullName: null, groomParents: null, brideParents: null,
    quoteText: null, quoteSource: null, coverUrl: null, publishedAt: null,
    events: [selected], gifts: [], media: [], wishes: [],
    settings: {
      themeKey: "editorial-ivory", designTokens: defaultDesignTokens,
      sectionOrder: ["events", "location"], sectionVisibility: {},
      dressCodeEnabled: false, dressCodeText: null, dressCodeColors: [],
      liveStreamEnabled: false, liveStreamUrl: null, musicEnabled: false, musicUrl: null,
      allowGuestMessage: true, rsvpDeadline: null,
    },
  };
  return {
    events: renderToStaticMarkup(createElement(EventsSection, { data })),
    location: renderToStaticMarkup(createElement(LocationSection, { data })),
    map: renderToStaticMarkup(createElement(LazyMap, { event: selected })),
  };
}

function mapHref(html: string, label: "Buka peta" | "Buka di Google Maps"): string | null {
  const match = html.match(new RegExp(`<a\\b[^>]*href="([^"]+)"[^>]*>\\s*${label}\\s*</a>`));
  return match?.[1].replace(/&amp;/g, "&") ?? null;
}

describe("Lokasi Google Maps pada undangan", () => {
  it("menampilkan pin URL dan tujuan tombol yang sama meski kamera dan koordinat tersimpan berbeda", () => {
    const url = "https://www.google.com/maps/place/Gedung/@-8.1234,111.5678,16z/data=!3m1!4b1!4m6!3m5!1scontoh!8m2!3d-6.2345!4d106.7891!16scontoh";
    const html = render({ mapsUrl: url });
    assert.equal(mapHref(html.events, "Buka peta"), url);
    assert.equal(mapHref(html.location, "Buka di Google Maps"), url);
    assert.match(html.events, /6\.2345° LS, 106\.7891° BT/);
    assert.doesNotMatch(html.events, /7\.9876°|110\.4321°|8\.1234°|111\.5678°/);
    assert.match(html.map, /inv-map__placeholder is-loading/);
    assert.doesNotMatch(html.map, /<iframe/);
  });

  it("tetap menyediakan kedua tombol peta saat hanya koordinat yang diisi", () => {
    const html = render({ mapsUrl: null });
    const eventsHref = mapHref(html.events, "Buka peta");
    assert.ok(eventsHref);
    assert.equal(mapHref(html.location, "Buka di Google Maps"), eventsHref);
    assert.equal(new URL(eventsHref).searchParams.get("query"), "-7.9876,110.4321");
    assert.match(html.events, /7\.9876° LS, 110\.4321° BT/);
    assert.match(html.map, /inv-map__placeholder is-loading/);
  });

  it("memakai alamat untuk kedua tombol peta saat koordinat belum diisi", () => {
    const html = render({ mapsUrl: null, mapsLat: null, mapsLng: null });
    const eventsHref = mapHref(html.events, "Buka peta");
    assert.ok(eventsHref);
    assert.equal(mapHref(html.location, "Buka di Google Maps"), eventsHref);
    assert.equal(new URL(eventsHref).searchParams.get("query"), event.address);
    assert.doesNotMatch(html.events, /° (?:LS|LU|BB|BT)/);
    assert.match(html.map, /inv-map__placeholder is-loading/);
  });

  it("menyediakan tautan pendek tanpa menampilkan koordinat atau embed lama", () => {
    const url = "https://maps.app.goo.gl/tujuanAcara";
    const html = render({ mapsUrl: url });
    assert.equal(mapHref(html.events, "Buka peta"), url);
    assert.equal(mapHref(html.location, "Buka di Google Maps"), url);
    assert.doesNotMatch(html.events, /7\.9876°|110\.4321°/);
    assert.doesNotMatch(html.map, /is-loading|<iframe|7\.9876|110\.4321/);
    assert.match(html.map, /Lihat lokasi melalui tombol Google Maps/);
  });

  it("tidak memakai koordinat lama ketika URL yang diisi tidak valid", () => {
    const html = render({ mapsUrl: "javascript:alert(1)" });
    assert.equal(mapHref(html.events, "Buka peta"), null);
    assert.equal(mapHref(html.location, "Buka di Google Maps"), null);
    assert.doesNotMatch(html.events, /7\.9876°|110\.4321°|javascript:/);
    assert.doesNotMatch(html.map, /is-loading|<iframe/);
    assert.match(html.map, /Peta belum tersedia/);
  });
});
