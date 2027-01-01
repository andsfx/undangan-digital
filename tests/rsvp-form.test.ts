import assert from "node:assert/strict";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RsvpForm } from "../components/invitation/rsvp-form";
import type { EventData, RsvpAnswer } from "../lib/invitation/types";

const event: EventData = {
  id: "akad", kind: "akad", title: "Akad Nikah",
  startsAt: "2030-03-04T02:00:00Z", endsAt: null,
  venueName: null, address: null, mapsUrl: null, mapsLat: null, mapsLng: null,
};

function render(initialResponses: RsvpAnswer[] = [], preview = false) {
  return renderToStaticMarkup(createElement(RsvpForm, {
    invitation: "undangan", guest: "ani", events: [event], seats: 3,
    initialResponses, closed: false, preview, allowGuestMessage: false, onSaved: () => {},
  }));
}

const historical: RsvpAnswer = { eventId: event.id, attendance: "ragu", paxCount: 2, message: "Pesan lama" };

it("formulir RSVP hanya menawarkan Hadir dan Tidak hadir, tanpa pilihan awal", () => {
  const html = render();
  assert.equal(html.match(/type="radio"/g)?.length, 2);
  assert.match(html, /value="hadir"/);
  assert.match(html, /value="tidak_hadir"/);
  assert.doesNotMatch(html, /value="ragu"|>Ragu<|type="radio"[^>]*checked|data-pax-event=/);
  assert.equal(html.match(/type="radio"[^>]*required/g)?.length, 2);
});

it("ringkasan tetap menampilkan jawaban Ragu yang tersimpan", () => {
  const html = render([historical]);
  assert.match(html, /Jawaban Anda tersimpan/);
  assert.match(html, /Ragu · 2 orang/);
  assert.match(html, />Ubah jawaban</);
  assert.doesNotMatch(html, /type="radio"/);
});

it("bidang perubahan untuk riwayat Ragu mengharuskan pilihan baru dan mempertahankan pesan", () => {
  const html = render([historical], true);
  assert.equal(html.match(/type="radio"/g)?.length, 2);
  assert.doesNotMatch(html, /type="radio"[^>]*checked|value="ragu"|data-pax-event=/);
  assert.match(html, /<textarea[^>]*>Pesan lama<\/textarea>/);
});

it("bidang perubahan mempertahankan pilihan Hadir dan Tidak hadir yang tersimpan", () => {
  const attending = render([{ ...historical, attendance: "hadir" }], true);
  assert.match(attending, /type="radio"[^>]*checked=""[^>]*value="hadir"/);
  assert.match(attending, /aria-label="Jumlah orang: 2"/);
  const absent = render([{ ...historical, attendance: "tidak_hadir", paxCount: 0 }], true);
  assert.match(absent, /type="radio"[^>]*checked=""[^>]*value="tidak_hadir"/);
  assert.doesNotMatch(absent, /data-pax-event=/);
});
