import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LazyMap } from "../components/invitation/lazy-map";
import { loadInvitation } from "../lib/invitation/load";
import { resolveEventLocation } from "../lib/invitation/maps";

const shortUrl = "https://maps.app.goo.gl/tujuanAcara";
const destination = "https://www.google.com/maps/place/Gedung/@-8.1234,111.5678,16z/data=!3m1!4b1!4m6!3m5!1scontoh!8m2!3d-6.2345!4d106.7891";

function invitationRow() {
  return {
    id: "undangan", slug: "undangan", groom_nickname: "Ardi", bride_nickname: "Dina",
    groom_full_name: null, bride_full_name: null, groom_parents: null, bride_parents: null,
    quote_text: null, quote_source: null, cover_photo_path: null, published_at: null,
    invitation_settings: null, gifts: [], media: [], wishes: [],
    events: [{
      id: "resepsi", kind: "resepsi", title: "Resepsi", starts_at: "2030-03-04T04:00:00Z",
      ends_at: null, venue_name: "Gedung Pernikahan", address: "Jalan Kenangan 10",
      maps_url: shortUrl, maps_lat: "-7.9876", maps_lng: "110.4321",
      sort_order: 0, is_active: true,
    }],
  };
}

function mockStoredInvitation(
  t: TestContext,
  row = invitationRow(),
  expand = () => new Response(null, { status: 302, headers: { location: destination } }),
  includeInactive = false,
) {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://maps-test.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
  t.after(() => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  });
  const requests = { expansions: 0 };
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === "maps-test.supabase.co" && url.pathname === "/rest/v1/invitations") {
      assert.equal(init?.method ?? "GET", "GET");
      assert.equal(url.searchParams.get("status"), includeInactive ? null : "eq.active");
      return Response.json(row);
    }
    assert.equal(url.href, shortUrl);
    assert.equal(init?.redirect, "manual");
    requests.expansions += 1;
    return expand();
  });
  return requests;
}

describe("preview Maps dari data undangan tersimpan", () => {
  for (const includeInactive of [false, true]) {
    it(`memulihkan preview tautan pendek lama pada ${includeInactive ? "preview dashboard" : "halaman undangan"} tanpa menyimpan ulang`, async (t) => {
      const requests = mockStoredInvitation(t, invitationRow(), undefined, includeInactive);

      const invitation = await loadInvitation("undangan", { includeInactive });
      assert.ok(invitation);
      const event = invitation.events[0];
      const location = resolveEventLocation(event);
      assert.ok(location.embedSrc, "preview harus tersedia untuk tautan pendek yang sudah tersimpan");
      assert.equal(new URL(location.embedSrc).searchParams.get("q"), "-6.2345,106.7891");
      assert.deepEqual(location.coordinates, { lat: -6.2345, lng: 106.7891 });
      assert.equal(requests.expansions, 1);
      const html = renderToStaticMarkup(createElement(LazyMap, { event }));
      assert.match(html, /inv-map__placeholder is-loading/);
      assert.doesNotMatch(html, /Lihat lokasi melalui tombol Google Maps/);
    });
  }

  it("mengembangkan tautan pendek yang sama sekali untuk beberapa acara", async (t) => {
    const row = invitationRow();
    row.events.push({ ...row.events[0], id: "akad", sort_order: 1 });
    const requests = mockStoredInvitation(t, row);
    const invitation = await loadInvitation("undangan");
    assert.ok(invitation);
    assert.equal(invitation.events.length, 2);
    for (const event of invitation.events) assert.ok(resolveEventLocation(event).embedSrc);
    assert.equal(requests.expansions, 1);
  });

  it("tetap memuat undangan dan tautan asli ketika Google tidak dapat dihubungi", async (t) => {
    const requests = mockStoredInvitation(t, invitationRow(), () => { throw new TypeError("offline"); });
    const invitation = await loadInvitation("undangan");
    assert.ok(invitation);
    assert.equal(invitation.events[0].mapsUrl, shortUrl);
    assert.deepEqual(resolveEventLocation(invitation.events[0]), {
      href: shortUrl, embedSrc: null, coordinates: null,
    });
    assert.equal(requests.expansions, 1);
  });

  it("tidak mengambil jaringan Google untuk URL tujuan yang sudah lengkap", async (t) => {
    const row = invitationRow();
    row.events[0].maps_url = destination;
    const requests = mockStoredInvitation(t, row);
    const invitation = await loadInvitation("undangan");
    assert.ok(invitation);
    assert.equal(invitation.events[0].mapsUrl, destination);
    assert.ok(resolveEventLocation(invitation.events[0]).embedSrc);
    assert.equal(requests.expansions, 0);
  });
});
