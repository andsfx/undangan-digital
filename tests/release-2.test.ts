import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fitWithin } from "../lib/client/image-compress";
import { CSV_BOM, csvCell, csvDocument } from "../lib/dashboard/csv";
import { OPENABLE_DELIVERY_STATUSES } from "../lib/dashboard/delivery-utils";
import { matchesGuestFilter } from "../lib/dashboard/guest-utils";
import { activeRsvpRows } from "../lib/dashboard/rsvp-utils";
import { couplePhotos } from "../lib/invitation/couple-media";
import { decideRsvpWish } from "../lib/invitation/rsvp-wish";
import type { MediaItem } from "../lib/invitation/types";

describe("akurasi RSVP soft-delete", () => {
  it("membuang baris RSVP milik tamu yang sudah dihapus", () => {
    const rows = [
      { id: "aktif", guest: { deleted_at: null } },
      { id: "hapus", guest: { deleted_at: "2026-12-01T00:00:00Z" } },
      { id: "hapus-array", guest: [{ deleted_at: "2026-12-02T00:00:00Z" }] },
      { id: "tanpa-join", guest: null },
    ];

    assert.deepEqual(
      activeRsvpRows(rows).map((row) => row.id),
      ["aktif", "tanpa-join"],
    );
  });

  it("filter 'Sudah buka, belum RSVP' memakai first_opened_at dan hasRsvp", () => {
    const opened = {
      delivery: "dibuka",
      first_opened_at: "2026-12-10T02:00:00Z",
      hasRsvp: false,
    };
    assert.equal(matchesGuestFilter(opened, "opened_no_rsvp"), true);
    assert.equal(matchesGuestFilter({ ...opened, hasRsvp: true }, "opened_no_rsvp"), false);
    assert.equal(
      matchesGuestFilter({ ...opened, first_opened_at: null }, "opened_no_rsvp"),
      false,
    );
    assert.equal(
      matchesGuestFilter({ delivery: "belum_dikirim", first_opened_at: null, hasRsvp: false }, "belum_dikirim"),
      true,
    );
  });
});

describe("status kirim saat undangan dibuka", () => {
  it("hanya belum_dikirim dan terkirim yang boleh naik menjadi dibuka", () => {
    assert.deepEqual([...OPENABLE_DELIVERY_STATUSES].sort(), ["belum_dikirim", "terkirim"]);
    assert.equal((OPENABLE_DELIVERY_STATUSES as readonly string[]).includes("dibuka"), false);
  });
});

describe("ekspor CSV", () => {
  it("menetralkan formula berbahaya dengan apostrof", () => {
    assert.equal(csvCell("=1+1"), "'=1+1");
    assert.equal(csvCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
    assert.equal(csvCell("-2"), "'-2");
    assert.equal(csvCell("@cmd"), "'@cmd");
    assert.equal(csvCell("\t=1"), "'\t=1");
    assert.equal(csvCell("\r=1"), "\"'\r=1\"");
  });

  it("meng-escape kutip, koma, dan baris baru sesuai RFC 4180", () => {
    assert.equal(csvCell("Budi Santoso"), "Budi Santoso");
    assert.equal(csvCell("Budi, S.Pd"), "\"Budi, S.Pd\"");
    assert.equal(csvCell('Kata "halo"'), "\"Kata \"\"halo\"\"\"");
    assert.equal(csvCell("baris1\nbaris2"), "\"baris1\nbaris2\"");
  });

  it("menambahkan UTF-8 BOM dan CRLF di awal dokumen", () => {
    const document = csvDocument(["nama,tautan", "Budi,https://vowed.web.id/u/budi"]);
    assert.equal(document.startsWith(CSV_BOM), true);
    assert.equal(document.startsWith("\uFEFF"), true);
    assert.equal(document, `${CSV_BOM}nama,tautan\r\nBudi,https://vowed.web.id/u/budi`);
  });
});

describe("integrasi RSVP → ucapan", () => {
  it("membuat ucapan pending saat kotak centang dipilih", () => {
    assert.deepEqual(
      decideRsvpWish({ shareAsWish: true, allowGuestMessage: true, message: "Selamat menempuh hidup baru" }),
      { action: "create", status: "pending" },
    );
  });

  it("tidak membuat ucapan bila tidak memilih atau pesan kosong", () => {
    assert.deepEqual(
      decideRsvpWish({ shareAsWish: false, allowGuestMessage: true, message: "Halo" }),
      { action: "none" },
    );
    assert.deepEqual(
      decideRsvpWish({ shareAsWish: true, allowGuestMessage: true, message: "   " }),
      { action: "none" },
    );
  });

  it("menolak pesan berisi URL dan saat ucapan tamu dinonaktifkan", () => {
    for (const message of ["cek https://spam.test", "www.spam.test", "wa.me/628123", "t.me/spam"]) {
      assert.deepEqual(
        decideRsvpWish({ shareAsWish: true, allowGuestMessage: true, message }),
        { action: "reject", code: "url" },
      );
    }
    assert.deepEqual(
      decideRsvpWish({ shareAsWish: true, allowGuestMessage: false, message: "Halo" }),
      { action: "reject", code: "closed" },
    );
  });
});

function mediaItem(id: string, kind: MediaItem["kind"], url: string | null): MediaItem {
  return {
    id,
    kind,
    storagePath: `${id}.webp`,
    url,
    caption: null,
    width: null,
    height: null,
  };
}

describe("foto couple tanpa duplikasi", () => {
  it("satu foto couple hanya mengisi slot pria", () => {
    const photos = couplePhotos([mediaItem("a", "couple", "https://img/a"), mediaItem("g", "gallery", "https://img/g")]);
    assert.equal(photos.groom?.id, "a");
    assert.equal(photos.bride, undefined);
  });

  it("dua foto couple dipetakan berurutan ke pria lalu wanita", () => {
    const photos = couplePhotos([
      mediaItem("a", "couple", "https://img/a"),
      mediaItem("b", "couple", "https://img/b"),
      mediaItem("c", "couple", "https://img/c"),
    ]);
    assert.equal(photos.groom?.id, "a");
    assert.equal(photos.bride?.id, "b");
  });

  it("foto tanpa signed URL tidak dianggap sebagai slot", () => {
    const photos = couplePhotos([
      mediaItem("kosong", "couple", null),
      mediaItem("b", "couple", "https://img/b"),
    ]);
    assert.equal(photos.groom?.id, "b");
    assert.equal(photos.bride, undefined);
  });
});

describe("fitWithin kompresi foto", () => {
  it("mempertahankan rasio untuk lanskap dan potret", () => {
    assert.deepEqual(fitWithin(4000, 3000, 1600), { width: 1600, height: 1200, scale: 0.4 });
    assert.deepEqual(fitWithin(3000, 4000, 1600), { width: 1200, height: 1600, scale: 0.4 });
  });

  it("tidak memperbesar foto kecil dan mendukung batas 0", () => {
    assert.deepEqual(fitWithin(800, 600, 1600), { width: 800, height: 600, scale: 1 });
    assert.deepEqual(fitWithin(800, 600, 0), { width: 800, height: 600, scale: 1 });
  });

  it("tidak menghasilkan dimensi nol pada foto sangat tipis", () => {
    const thin = fitWithin(10000, 1, 1600);
    assert.equal(thin.width, 1600);
    assert.equal(thin.height, 1);
  });
});

describe("batas bucket Supabase Storage", () => {
  const sql = readFileSync(
    path.join(process.cwd(), "prisma/migrations/20261222000000_storage_bucket_limits/migration.sql"),
    "utf8",
  );

  it("membatasi covers dan invitation-media ke 4 MB", () => {
    assert.match(sql, /where id = 'covers'/);
    assert.match(sql, /where id = 'invitation-media'/);
    assert.equal((sql.match(/file_size_limit = 4194304/g) ?? []).length, 2);
  });

  it("membatasi MIME gambar wajib dan menyertakan audio untuk invitation-media", () => {
    assert.match(sql, /allowed_mime_types = array\['image\/jpeg', 'image\/png', 'image\/webp'\]\s+where id = 'covers'/);
    const mediaBlock = sql.slice(sql.indexOf("where id = 'invitation-media'") - 400);
    assert.match(mediaBlock, /'image\/webp'/);
    assert.match(mediaBlock, /'audio\/mpeg'/);
    assert.doesNotMatch(mediaBlock, /'image\/svg\+xml'|'text\/html'/);
  });
});
