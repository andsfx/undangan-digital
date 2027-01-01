import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InvitationView } from "../components/invitation/invitation-view";
import { PrivateInvitation } from "../components/invitation/private-invitation";
import { formatClosingFamily } from "../components/invitation/sections/closing";
import { formatCoupleParents, formatParents, parseParents } from "../lib/invitation/parents";
import { buildBoardingThemeVars } from "../components/invitation/theme";
import { contrastRatio } from "../lib/invitation/contrast";
import { compactDatePill, flightCode } from "../lib/invitation/flight";
import { buildIcsContent, calendarUrl } from "../lib/invitation/format";
import { buildInvitationMetadata } from "../lib/invitation/metadata";
import { eventSchedule } from "../lib/invitation/schedule";
import { resolveThemeColors, THEME_PRESETS } from "../lib/invitation/themes";
import {
  defaultDesignTokens, KNOWN_SECTION_KEYS, type EventData, type GuestData,
  type InvitationPageData, type InvitationSettingsData, type RsvpAnswer,
} from "../lib/invitation/types";

const akad: EventData = {
  id: "akad", kind: "akad", title: "Akad Nikah", venueName: "Masjid Kota",
  startsAt: "2030-03-04T02:00:00Z", endsAt: "2030-03-04T03:30:00Z",
  address: null, mapsUrl: "https://maps.google.com/?q=Masjid", mapsLat: null, mapsLng: null,
};
const resepsi: EventData = {
  ...akad, id: "resepsi", kind: "resepsi", title: "Resepsi", venueName: "Balai Kartini",
  startsAt: "2030-08-11T18:00:00Z", endsAt: "2030-08-11T20:00:00Z",
};
const guest: GuestData = {
  id: "tamu", slug: "budi", name: "Budi", displayName: "Bapak Budi", title: "bapak",
  category: "tamu", seats: 2, rsvps: [],
};
const answer: RsvpAnswer = { eventId: akad.id, attendance: "hadir", paxCount: 2, message: "Selamat!" };
const old = { ...answer, eventId: "dibatalkan", message: "Jawaban acara lama" };
const settings: InvitationSettingsData = {
  themeKey: "editorial-ivory", designTokens: defaultDesignTokens,
  sectionOrder: [...KNOWN_SECTION_KEYS], sectionVisibility: {},
  dressCodeEnabled: false, dressCodeText: null, dressCodeColors: [],
  liveStreamEnabled: true, liveStreamUrl: "https://example.org/siaran",
  musicEnabled: true, musicUrl: "/musik.mp3", allowGuestMessage: true, rsvpDeadline: null,
};
const photo = {
  id: "galeri", kind: "gallery" as const, storagePath: "galeri.jpg", width: 400, height: 600,
  url: "https://example.supabase.co/storage/v1/object/sign/invitation-media/galeri.jpg", caption: "Foto keluarga",
};
const invitation: InvitationPageData = {
  id: "undangan", slug: "demo-undangan", groomNickname: "Rangga", brideNickname: "Ayu",
  groomFullName: null, brideFullName: null, groomParents: null, brideParents: null,
  quoteText: "Doa kami", quoteSource: null, coverUrl: null, publishedAt: null, settings, guest,
  events: [akad, resepsi],
  gifts: [{ id: "bank", kind: "bank", provider: "Bank", accountName: "Ayu", accountNumber: "1234",
    address: null, qrisUrl: null, qrisUnavailable: false }],
  media: [photo, { ...photo, id: "cerita", kind: "story", caption: "Pertemuan pertama", url: null }],
  wishes: [{ id: "ucapan", name: "Tika", message: "Bahagia selalu", createdAt: "2030-02-01T01:00:00Z" }],
};

function render(changes: Partial<InvitationPageData> = {}, overrides: Partial<InvitationSettingsData> = {}, preview = false) {
  return renderToStaticMarkup(createElement(InvitationView, {
    data: { ...invitation, ...changes, settings: { ...settings, ...overrides } }, disableTracking: preview,
  }));
}

function destinations(html: string) {
  const links = html.match(/<nav[^>]*aria-label="Navigasi cepat undangan"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? "";
  return Array.from(links.matchAll(/href="#([^"]+)"/g), ([, id]) => id);
}

describe("Navigasi dan isi undangan", () => {
  it("mengutamakan acara, lokasi dan RSVP tanpa mengacak urutan yang dipilih pemilik", () => {
    const html = render();
    assert.deepEqual(destinations(html), ["events", "location", "gallery", "rsvp"]);
    assert.match(html, /Pertemuan pertama/);
    assert.match(html, /href="#rsvp">Konfirmasi kehadiran/);
    assert.match(html, /Simpan e-tiket/);
    assert.match(html, /Bapak Budi/);
    assert.match(html, /Salin nomor rekening/);
    assert.match(html, /Perbesar foto 1: Foto keluarga/);
    assert.match(html, /src="https:\/\/example\.supabase\.co\/storage\/v1\/object\/sign\/invitation-media\/galeri.jpg"/);
    assert.doesNotMatch(html, /<iframe|seat 0|ON TIME|GATE A1|ON BOARD|CHECK-IN|Nama panggilan:/i);
    assert.equal(html.match(/type="radio"/g)?.length, 4);
    assert.doesNotMatch(html, /type="radio"[^>]*checked/);
    for (const id of destinations(html)) assert.ok(html.includes(`id="${id}"`));
    const custom = render({}, { sectionOrder: ["cover", "rsvp", "gift", "story", "gallery", "events", "location"] });
    assert.deepEqual(destinations(custom), ["rsvp", "gallery", "events", "location"]);
    assert.ok(custom.indexOf('id="rsvp"') < custom.indexOf('id="gift"'));
  });

  it("tidak menautkan bagian yang disembunyikan, tidak dipilih, atau tanpa isi", () => {
    const onlyLocation = render({}, { sectionOrder: ["location"] });
    assert.deepEqual(destinations(onlyLocation), ["location"]);
    assert.doesNotMatch(onlyLocation, /#rsvp|id="rsvp"|id="countdown"|<form/);
    const hidden = render({ media: [{ ...photo, url: null }], gifts: [] }, {
      sectionVisibility: { rsvp: false, countdown: false, location: false }, liveStreamEnabled: false,
    });
    assert.deepEqual(destinations(hidden), ["couple", "events"]);
    assert.doesNotMatch(hidden, /#rsvp|id="(?:rsvp|story|gift|gallery|location|countdown|live_stream)"|Bahagia selalu/);
    assert.match(hidden, /id="hero"/);
  });

  it("menempatkan hitung mundur sesuai urutan dan tetap menyediakan pilihan tampilan", () => {
    const html = render({}, { sectionOrder: ["cover", "quote", "events", "countdown", "closing"] });
    assert.ok(html.indexOf('id="hero"') < html.indexOf('id="quote"'));
    assert.ok(html.indexOf('id="events"') < html.indexOf('id="countdown"'));
    assert.ok(html.indexOf('id="countdown"') < html.indexOf('id="closing"'));
    assert.match(html, /Berdampingan/);
    const first = render({}, { sectionOrder: ["countdown", "quote", "events"] });
    assert.equal(first.match(/id="countdown"/g)?.length, 1);
    assert.ok(first.indexOf('id="countdown"') < first.indexOf('id="quote"'));
  });

  it("hanya menawarkan ucapan untuk umum dan tidak membocorkan isi tamu pada tautan privat", () => {
    const html = render({ guest: undefined });
    assert.match(html, /href="#rsvp">Kirim ucapan/);
    assert.match(html, /href="#rsvp"[^>]*>Ucapan/);
    assert.doesNotMatch(html, /Simpan e-tiket|Kirim jawaban|type="radio"|Bapak Budi/);
    const disabled = render({ guest: undefined, wishes: [] }, { allowGuestMessage: false });
    assert.doesNotMatch(disabled, /href="#rsvp"|type="submit"/);
    const privateHtml = renderToStaticMarkup(createElement(PrivateInvitation, { slug: invitation.slug }));
    assert.match(privateHtml, /Undangan ini bersifat privat/);
    assert.doesNotMatch(privateHtml, /<form|Bapak Budi|Balai Kartini|Akad Nikah|Sobek tiket/);
  });

  it("mengikuti alokasi satu acara dan tidak mengarang tanggal bila belum ada jadwal", () => {
    const single = render({ events: [resepsi] });
    assert.equal(single.match(/type="radio"/g)?.length, 2);
    assert.doesNotMatch(single, /Masjid Kota|Akad Nikah|RA-0403/);
    const empty = render({ events: [] });
    assert.match(empty, /Tanggal menyusul/);
    assert.match(empty, /href="#rsvp">Kirim ucapan/);
    assert.doesNotMatch(empty, /RA-2026|calendar\.google|id="(?:countdown|events|location)"|Kirim jawaban|type="radio"/);
    assert.equal(flightCode("李", "王"), "李王");
    assert.equal(compactDatePill("tanggal invalid"), "Menyusul");
    assert.equal(
      formatClosingFamily("Bapak H. Sutrisno & Ibu Hj. Ratna", "Bapak I Made Wirawan & Ibu Ni Luh Sari"),
      "Keluarga besar Bapak H. Sutrisno & I Made Wirawan",
    );
    assert.equal(
      formatClosingFamily("Putra dari Bpk. Budi & Ibu Ani", "Ibu Sari"),
      "Keluarga besar Bapak Budi & Ibu Sari",
    );
    assert.deepEqual(parseParents("Bapak H. Sutrisno & Ibu Hj. Ratna"), {
      father: "H. Sutrisno",
      mother: "Hj. Ratna",
    });
    assert.deepEqual(parseParents("Putra pertama dari Bpk. Budi dan Ibu Ani"), {
      father: "Budi",
      mother: "Ani",
    });
    assert.deepEqual(parseParents("Ibu Sari & Bapak (Alm.) Joko"), {
      father: "(Alm.) Joko",
      mother: "Sari",
    });
    assert.deepEqual(parseParents("Alm. Bapak Ahmad\nAlmh. Ibu Siti"), {
      father: "Alm. Ahmad",
      mother: "Almh. Siti",
    });
    assert.equal(
      formatParents({ father: "Bapak H. Sutrisno", mother: "Ibu Hj. Ratna" }),
      "Bapak H. Sutrisno & Ibu Hj. Ratna",
    );
    assert.equal(formatParents({ father: "", mother: "Ibu Sari" }), "Ibu Sari");
    assert.equal(formatParents({ father: "", mother: "" }), null);
    assert.equal(
      formatCoupleParents("Putra dari Bpk. Budi & Ibu Ani"),
      "Bapak Budi & Ibu Ani",
    );

    const withParents = render({
      groomParents: formatParents({ father: "H. Sutrisno", mother: "Hj. Ratna" }),
      brideParents: formatParents({ father: "I Made Wirawan", mother: "Ni Luh Sari" }),
    });
    assert.match(withParents, /Bapak H\. Sutrisno &amp; Ibu Hj\. Ratna/);
    assert.match(withParents, /Bapak I Made Wirawan &amp; Ibu Ni Luh Sari/);
    assert.match(withParents, /Keluarga besar Bapak H\. Sutrisno &amp; I Made Wirawan/);
  });
});

describe("Jawaban dan pratinjau", () => {
  it("menampilkan ringkasan jawaban aktif dan menyingkirkan jawaban acara lama", () => {
    const active = render({ guest: { ...guest, rsvps: [answer, old] } });
    assert.match(active, /href="#rsvp">Lihat atau ubah jawaban/);
    assert.match(active, /Hadir · 2 orang/);
    assert.match(active, /Belum ada jawaban/);
    assert.match(active, />Ubah jawaban</);
    assert.doesNotMatch(active, /Jawaban acara lama/);
    const stale = render({ guest: { ...guest, rsvps: [old] } });
    assert.match(stale, /Kirim jawaban/);
    assert.doesNotMatch(stale, /Simpan perubahan|Jawaban acara lama|Jawaban Anda tersimpan/);
  });

  it("menutup formulir tepat tengah malam Jakarta, termasuk untuk jawaban usang", (t) => {
    const before = Date.parse("2030-03-03T16:59:59.999Z");
    t.mock.timers.enable({ apis: ["Date"], now: before });
    const deadline = { rsvpDeadline: "2030-03-03" };
    assert.match(render({}, deadline), /Kirim jawaban/);
    assert.equal(eventSchedule(invitation.events, before, deadline.rsvpDeadline).nextChange, before + 1);
    t.mock.timers.tick(1);
    for (const rsvps of [[], [old], [answer]]) {
      const html = render({ guest: { ...guest, rsvps } }, deadline);
      assert.match(html, /href="#rsvp">Lihat status konfirmasi/);
      assert.match(html, /Konfirmasi kehadiran sudah ditutup/);
      assert.match(html, /type="submit"[^>]*>Kirim ucapan/);
      assert.doesNotMatch(html, /Kirim jawaban|Simpan perubahan|Ubah jawaban|type="radio"|Jawaban acara lama/);
      if (rsvps.includes(answer)) assert.match(html, /Hadir · 2 orang/);
      else assert.doesNotMatch(html, /Jawaban Anda tersimpan/);
    }
  });

  it("pratinjau tidak bisa mengirim meski memakai tamu yang sudah menjawab", () => {
    for (const person of [undefined, guest, { ...guest, rsvps: [answer] }]) {
      const html = render({ guest: person }, {}, true);
      assert.match(html, /Pratinjau saja/);
      assert.match(html, /<textarea[^>]*readOnly/i);
      if (person) assert.match(html, /<fieldset[^>]*disabled/);
      assert.doesNotMatch(html, /<form|type="submit"|Putar musik|Musik mulai|Pakai tema ini|Simpan perubahan/);
    }
  });
});

describe("Acara utama dan batas waktu", () => {
  it("memilih menurut waktu, mendahulukan yang berlangsung dan pindah tepat saat selesai", (t) => {
    const start = Date.parse(akad.startsAt);
    const end = Date.parse(akad.endsAt!);
    t.mock.timers.enable({ apis: ["Date"], now: start - 1 });
    const reversed = { events: [resepsi, akad] };
    const before = render(reversed);
    assert.match(before, /RA-0403/);
    assert.match(before, /role="timer"[^]*?>01<\/span><span[^>]*>Detik/);
    assert.equal(eventSchedule(reversed.events, start - 1).nextChange, start);
    t.mock.timers.tick(1);
    const during = render(reversed);
    assert.match(during, /Sedang berlangsung/);
    assert.doesNotMatch(during, /role="timer"/);
    assert.equal(eventSchedule(reversed.events, start).nextChange, end);
    t.mock.timers.tick(end - start);
    const between = render();
    assert.match(between, /RA-1208/);
    assert.doesNotMatch(between, /RA-0403/);
    assert.match(between, /12 AGU 2030/);
    const hero = between.split('id="hero"')[1].split("</section>")[0];
    assert.match(hero, /Balai Kartini/);
    assert.match(hero, /20300811T180000Z%2F20300811T200000Z/);
    assert.match(hero, /aria-label="Simpan ke kalender: Resepsi"/);
    assert.match(buildInvitationMetadata(invitation, null).description!, /12 Agustus 2030/);
    t.mock.timers.tick(Date.parse(resepsi.endsAt!) - end);
    const finished = render();
    assert.match(finished, /Acara selesai/);
    assert.doesNotMatch(finished, /role="timer"|Sedang berlangsung/);
    assert.equal(eventSchedule(invitation.events, Date.now()).nextChange, Infinity);
  });

  it("tidak menganggap durasi yang tidak diketahui sebagai berlangsung atau selesai", (t) => {
    const now = Date.parse(akad.startsAt);
    t.mock.timers.enable({ apis: ["Date"], now });
    const openEnd = { ...akad, endsAt: null };
    const html = render({ events: [openEnd] });
    assert.match(html, /Waktu mulai sudah lewat/);
    assert.doesNotMatch(html, /Sedang berlangsung|Acara selesai|role="timer"/);
    assert.doesNotMatch(buildIcsContent(openEnd), /DTEND:/);
    assert.equal(new URL(calendarUrl(openEnd)).searchParams.get("dates"), "20300304T020000Z/20300304T020000Z");
    assert.equal(eventSchedule([openEnd, resepsi], now).event?.id, resepsi.id);
    assert.equal(eventSchedule([], now).phase, null);
  });
});

describe("Palet Boarding Wedding", () => {
  for (const { key, label, colors } of THEME_PRESETS) {
    it(`${label}: teks, tombol, dan fokus terbaca pada pasangannya`, () => {
      const vars = buildBoardingThemeVars(colors, key);
      for (const [fg, bg, min] of [
        ["--bw-accent-text", "--bw-card", 4.5], ["--bw-accent-text", "--bw-bg", 4.5],
        ["--bw-on-fill", "--bw-fill", 4.5], ["--bw-btn-fg", "--bw-btn-bg", 4.5],
        ["--bw-dark-accent", "--bw-dark-surface", 4.5], ["--bw-dark-ink", "--bw-dark-surface", 4.5],
        ["--bw-ink", "--bw-bg", 3], ["--bw-ink", "--bw-card", 3], ["--c-field-border", "--bw-card", 3],
      ] as const) {
        assert.ok((contrastRatio(vars[fg], vars[bg]) ?? 0) >= min, `${label}: ${fg} pada ${bg}`);
      }
    });
  }

  it("membedakan palet lama dari perubahan pemilik yang hanya menyentuh satu token", () => {
    const key = "editorial-ivory";
    const legacy = { bg: "#f3ede2", surface: "#fffcf6", text: "#1d2a2d", muted: "#656b66", accent: "#1f5a60" };
    for (const muted of ["#656b66", "#7d827e"]) {
      assert.deepEqual(resolveThemeColors(key, { ...legacy, muted }), defaultDesignTokens.colors);
    }
    assert.equal(buildBoardingThemeVars({ ...legacy, surface: "#fffffa" }, key)["--bw-card"], "#fffffa");
    const custom = buildBoardingThemeVars({ ...defaultDesignTokens.colors, accent: "#993300" }, key);
    assert.equal(custom["--bw-accent"], "#993300");
    assert.equal(custom["--bw-accent-text"], "#993300");
    assert.equal(custom["--bw-fill"], "#993300");
    assert.ok((contrastRatio(custom["--bw-on-fill"], custom["--bw-fill"]) ?? 0) >= 4.5);
  });

  it("mengalihkan preset pensiun (Deep Teal, Stub Sand, Midnight) ke First Class", () => {
    assert.deepEqual(
      THEME_PRESETS.map((preset) => preset.key),
      ["editorial-ivory"],
    );
    const retired = [
      ["forest-sage", { bg: "#0b2b2b", surface: "#103a39", text: "#f8f2e7", muted: "#b9d3c6", accent: "#b9d3c6" }],
      ["terracotta-sunset", { bg: "#efe6d6", surface: "#fffdf8", text: "#2e1d15", muted: "#6f5142", accent: "#a8481f" }],
      ["midnight-ink", { bg: "#101418", surface: "#171d23", text: "#eef2f5", muted: "#a9b8c3", accent: "#c9a86a" }],
    ] as const;
    for (const [legacyKey, legacyColors] of retired) {
      assert.deepEqual(resolveThemeColors(legacyKey, legacyColors), defaultDesignTokens.colors);
      assert.equal(buildBoardingThemeVars(legacyColors, legacyKey)["--bw-accent"], "#B8965A");
    }
  });
});
