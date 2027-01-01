import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveEventMapFields, resolveMapsUrl } from "../lib/dashboard/resolve-maps-url";
import { MAX_MAPS_URL_LENGTH, parseGoogleMapsUrl, resolveEventLocation } from "../lib/invitation/maps";

const stale = { mapsLat: -8.12, mapsLng: 111.34, address: "Alamat lama" };
const destination = "https://www.google.com/maps/place/Gedung/@-8.12,111.34,17z/data=!4m6!3m5!8m2!3d-6.2345!4d106.7891";

function embedQuery(location: ReturnType<typeof resolveEventLocation>) {
  assert.ok(location.embedSrc);
  return new URL(location.embedSrc).searchParams.get("q");
}

describe("tujuan Google Maps", () => {
  it("memakai pin terpilih alih-alih kamera atau koordinat manual lama", () => {
    const location = resolveEventLocation({ ...stale, mapsUrl: destination });
    assert.deepEqual(location.coordinates, { lat: -6.2345, lng: 106.7891 });
    assert.equal(location.href, destination);
    assert.equal(embedQuery(location), "-6.2345,106.7891");
  });

  it("memakai pin tujuan terakhir ketika URL berisi beberapa pin", () => {
    const location = resolveEventLocation({
      mapsUrl: "https://www.google.com/maps/dir/Asal/Tujuan/data=!3d-7.1!4d110.2!3d-6.3!4d106.4",
    });
    assert.deepEqual(location.coordinates, { lat: -6.3, lng: 106.4 });
    assert.equal(embedQuery(location), "-6.3,106.4");
  });

  it("mengikuti parameter tujuan arah sebelum pin dan asal", () => {
    for (const key of ["destination", "daddr"]) {
      const location = resolveEventLocation({
        ...stale, mapsUrl: `https://www.google.com/maps/dir/data=!3d1!4d2?origin=3,4&${key}=-6.2,106.8`,
      });
      assert.deepEqual(location.coordinates, { lat: -6.2, lng: 106.8 });
      assert.equal(embedQuery(location), "-6.2,106.8");
    }
  });

  it("membaca koordinat dan alamat pada query, q, destination, dan daddr", () => {
    for (const key of ["query", "q", "destination", "daddr"]) {
      const url = new URL("https://www.google.com/maps");
      url.searchParams.set(key, "loc:0, 106.8");
      const pin = resolveEventLocation({ ...stale, mapsUrl: url.href });
      assert.deepEqual(pin.coordinates, { lat: 0, lng: 106.8 });
      url.searchParams.set(key, "Gedung & Taman Jakarta");
      const address = resolveEventLocation({ ...stale, mapsUrl: url.href });
      assert.equal(address.coordinates, null);
      assert.equal(embedQuery(address), "Gedung & Taman Jakarta");
    }
  });

  it("mendekode nama tempat dan mengambil tujuan akhir pada rute", () => {
    for (const [path, expected] of [
      ["place/Gedung+Pernikahan/@-8,111,15z", "Gedung Pernikahan"],
      ["search/Jalan%20Kenangan%2010", "Jalan Kenangan 10"],
      ["dir/Asal/Tujuan+Acara/@-8,111,15z/data=!4m2", "Tujuan Acara"],
    ]) {
      const location = resolveEventLocation({ ...stale, mapsUrl: `https://www.google.com/maps/${path}` });
      assert.equal(embedQuery(location), expected);
      assert.equal(location.coordinates, null);
    }
  });

  it("mempertahankan tanda plus terenkode pada Plus Code", () => {
    for (const [path, expected] of [
      ["search/8FVC9G8F%2B6X", "8FVC9G8F+6X"],
      ["place/9G8F%2B6X+Zurich", "9G8F+6X Zurich"],
    ]) {
      const location = resolveEventLocation({ ...stale, mapsUrl: `https://www.google.com/maps/${path}` });
      assert.equal(embedQuery(location), expected);
      assert.equal(location.coordinates, null);
    }
  });

  it("tidak menurunkan pin atau embed dari koordinat cadangan ketika URL menentukan Place ID", () => {
    for (const [target, id] of [["query", "query_place_id"], ["destination", "destination_place_id"]]) {
      const url = new URL("https://www.google.com/maps/dir/Asal/Tujuan/@1,2,16z/data=!3d3!4d4");
      url.searchParams.set("api", "1");
      url.searchParams.set(target, "0,0");
      url.searchParams.set(id, "ChIJsU30zM1qkFQRbnOm1_LBoG0");
      assert.deepEqual(resolveEventLocation({ ...stale, mapsUrl: url.href }), {
        href: url.href, embedSrc: null, coordinates: null,
      });
    }
  });

  it("membaca ll, center, dan koordinat kamera jika tidak ada tujuan lain", () => {
    for (const suffix of ["?ll=-6.2,106.8", "?center=-6.2,106.8", "/@-6.2,106.8,16z"]) {
      assert.deepEqual(resolveEventLocation({ mapsUrl: `https://maps.google.com/maps${suffix}` }).coordinates, { lat: -6.2, lng: 106.8 });
    }
  });

  it("mempertahankan embed Google yang sudah menentukan tujuan", () => {
    const url = "https://www.google.com/maps/embed?pb=!1m18!1m12!3d-6.2!4d106.8";
    assert.deepEqual(resolveEventLocation({ ...stale, mapsUrl: url }), { href: url, embedSrc: url, coordinates: null });
  });

  it("tidak mengambil koordinat atau alamat lama jika URL belum mengungkap tujuan", () => {
    for (const url of ["https://maps.app.goo.gl/acara", "https://goo.gl/maps/acara", "https://www.google.com/maps?cid=123"]) {
      assert.deepEqual(resolveEventLocation({ ...stale, mapsUrl: url }), { href: url, embedSrc: null, coordinates: null });
    }
    assert.deepEqual(resolveEventLocation({ ...stale, mapsUrl: "https://example.org/" }), { href: null, embedSrc: null, coordinates: null });
  });

  it("menghasilkan tombol dan embed untuk koordinat manual termasuk nol dan batas", () => {
    for (const [lat, lng] of [[0, 0], [90, -180], [-90, 180]]) {
      const location = resolveEventLocation({ mapsLat: lat, mapsLng: lng, address: "Alamat cadangan" });
      assert.deepEqual(location.coordinates, { lat, lng });
      assert.equal(embedQuery(location), `${lat},${lng}`);
      assert.ok(location.href);
      assert.equal(new URL(location.href).searchParams.get("query"), `${lat},${lng}`);
    }
  });

  it("memakai alamat atau nama tempat jika URL dan koordinat lengkap tidak tersedia", () => {
    assert.equal(embedQuery(resolveEventLocation({ mapsLat: 0, address: "  Jalan Kenangan 10  ", venueName: "Gedung" })), "Jalan Kenangan 10");
    assert.equal(embedQuery(resolveEventLocation({ mapsLat: Infinity, mapsLng: 106, venueName: "Gedung" })), "Gedung");
    assert.equal(embedQuery(resolveEventLocation({ mapsLat: 91, mapsLng: 181, venueName: "Gedung" })), "Gedung");
    assert.deepEqual(resolveEventLocation({}), { href: null, embedSrc: null, coordinates: null });
  });
});

describe("validasi URL Google Maps", () => {
  it("menerima host Google Maps dan menormalkan HTTP menjadi HTTPS", () => {
    for (const url of [
      "http://www.google.co.id/maps?q=Jakarta", "https://maps.google.com/?q=Jakarta",
      "https://google.com/maps/search/?api=1&query=Jakarta", "https://maps.app.goo.gl/acara?g_st=iw",
      "https://goo.gl/maps/acara", "https://www.google.co.uk/maps?q=London",
    ]) {
      assert.equal(parseGoogleMapsUrl(url)?.protocol, "https:");
    }
  });

  it("menolak host tipuan, kredensial, port asing, protokol lain, dan karakter kontrol", () => {
    for (const url of [
      "https://google.com.evil.test/maps", "https://maps.app.goo.gl.evil.test/acara",
      "https://user:pass@www.google.com/maps", "https://www.google.com:444/maps",
      "javascript:alert(1)", "file:///maps", "https://127.0.0.1/maps",
      "https://www.google.com/url?q=https://evil.test", "https://goo.gl/acara",
      "https://maps.app.goo.gl/", "https://maps.app.goo.gl/a/b",
      "https://www.google.com/maps\t?q=Jakarta", "https://www.google.com/maps?q=Jalan Jakarta",
      "https://www.google.com\\maps", `https://www.google.com/maps?q=${"a".repeat(MAX_MAPS_URL_LENGTH)}`,
    ]) {
      assert.equal(parseGoogleMapsUrl(url), null, url);
    }
  });
});

describe("penyimpanan lokasi acara", () => {
  it("mengikuti URL lengkap tanpa mengambil jaringan dan mengabaikan koordinat manual", async (t) => {
    const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("Tidak boleh fetch"); });
    assert.deepEqual(await resolveEventMapFields(`  ${destination}  `, "tidak valid", "999"), {
      mapsUrl: destination, mapsLat: -6.2345, mapsLng: 106.7891, fieldErrors: {},
    });
    assert.equal(fetch.mock.callCount(), 0);
  });

  it("membersihkan koordinat lama jika URL hanya menyediakan nama tempat", async () => {
    const url = "https://www.google.com/maps?q=Gedung+Pernikahan";
    assert.deepEqual(await resolveEventMapFields(url, "-8.12", "111.34"), {
      mapsUrl: url, mapsLat: null, mapsLng: null, fieldErrors: {},
    });
  });

  it("tidak menyimpan koordinat cadangan sebagai tujuan Place ID", async () => {
    for (const [target, id] of [["query", "query_place_id"], ["destination", "destination_place_id"]]) {
      const url = `https://www.google.com/maps?api=1&${target}=0,0&${id}=ChIJsU30zM1qkFQRbnOm1_LBoG0`;
      assert.deepEqual(await resolveEventMapFields(url, "-8.12", "111.34"), {
        mapsUrl: url, mapsLat: null, mapsLng: null, fieldErrors: {},
      });
    }
  });

  it("mengembangkan tautan pendek dan memvalidasi setiap redirect sebelum fetch", async (t) => {
    const urls = ["https://maps.app.goo.gl/acara", "https://goo.gl/maps/acara"];
    const responses = [
      new Response(null, { status: 302, headers: { location: urls[1] } }),
      new Response(null, { status: 301, headers: { location: destination } }),
    ];
    let calls = 0;
    t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(String(input), urls[calls]);
      assert.equal(init?.redirect, "manual");
      assert.equal(init?.cache, "no-store");
      assert.equal(init?.method, "GET");
      assert.ok(init?.signal);
      return responses[calls++];
    });
    assert.deepEqual(await resolveMapsUrl(urls[0]), { url: destination, coordinates: { lat: -6.2345, lng: 106.7891 } });
    assert.equal(calls, 2);
  });

  it("menerima redirect relatif dan membatalkan badan respons yang tidak digunakan", async (t) => {
    const response = new Response("unused", { status: 307, headers: { location: "/maps/acara" } });
    const cancel = t.mock.method(response.body!, "cancel", async () => {});
    let calls = 0;
    t.mock.method(globalThis, "fetch", async () => ++calls === 1
      ? response
      : new Response(null, { status: 308, headers: { location: destination } }));
    const result = await resolveMapsUrl("https://goo.gl/maps/awal");
    assert.equal(result.url, destination);
    assert.equal(cancel.mock.callCount(), 1);
    assert.equal(calls, 2);
  });

  it("menolak redirect ke host lain tanpa mem-fetch tujuannya", async (t) => {
    const fetch = t.mock.method(globalThis, "fetch", async () =>
      new Response(null, { status: 302, headers: { location: "https://127.0.0.1/private" } }));
    await assert.rejects(resolveMapsUrl("https://maps.app.goo.gl/acara"), /salin URL lengkap/);
    assert.equal(fetch.mock.callCount(), 1);
  });

  it("membatasi loop redirect sampai lima pengambilan", async (t) => {
    const fetch = t.mock.method(globalThis, "fetch", async () =>
      new Response(null, { status: 302, headers: { location: "https://maps.app.goo.gl/acara" } }));
    await assert.rejects(resolveMapsUrl("https://maps.app.goo.gl/acara"), /salin URL lengkap/);
    assert.equal(fetch.mock.callCount(), 5);
  });

  it("memberikan pesan pemulihan ketika redirect hilang, jaringan gagal, atau status tidak sesuai", async (t) => {
    const responses = [
      () => new Response(null, { status: 302 }),
      () => new Response(null, { status: 200 }),
      () => new Response(null, { status: 404 }),
      () => { throw new TypeError("koneksi terputus"); },
    ];
    t.mock.method(globalThis, "fetch", async () => responses.shift()!());
    for (let i = 0; i < 4; i++) {
      await assert.rejects(resolveMapsUrl("https://maps.app.goo.gl/acara"), /salin URL lengkap/);
    }
  });

  it("membatalkan tautan pendek setelah lima detik dan mengembalikan error bidang URL", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let signal: AbortSignal | null | undefined;
    t.mock.method(globalThis, "fetch", (_input: string | URL | Request, init?: RequestInit) => {
      signal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
    });
    const pending = resolveEventMapFields("https://maps.app.goo.gl/acara", "-8", "111");
    assert.ok(signal);
    t.mock.timers.tick(5000);
    const result = await pending;
    assert.equal(signal.aborted, true);
    assert.match(result.fieldErrors.maps_url, /salin URL lengkap/);
    assert.equal(result.mapsLat, null);
    assert.equal(result.mapsLng, null);
  });

  it("menerima pasangan koordinat manual dan nol saat URL kosong", async () => {
    assert.deepEqual(await resolveEventMapFields(" ", " 0 ", "0"), {
      mapsUrl: null, mapsLat: 0, mapsLng: 0, fieldErrors: {},
    });
    assert.deepEqual(await resolveEventMapFields("", "-90", "180"), {
      mapsUrl: null, mapsLat: -90, mapsLng: 180, fieldErrors: {},
    });
    assert.deepEqual(await resolveEventMapFields("", "", ""), {
      mapsUrl: null, mapsLat: null, mapsLng: null, fieldErrors: {},
    });
  });

  it("menolak koordinat parsial, bukan angka, tak hingga, atau di luar batas", async () => {
    for (const [lat, lng] of [["1", ""], ["", "2"], ["abc", "2"], ["Infinity", "2"], ["91", "0"], ["0", "-181"]]) {
      const result = await resolveEventMapFields("", lat, lng);
      assert.ok(Object.keys(result.fieldErrors).length > 0, `${lat},${lng}`);
    }
  });
});
