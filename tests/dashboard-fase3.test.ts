import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countGuestsByFilter,
  filterAdminInvitations,
  filterAdminUsers,
  filterRsvpRows,
  type AdminInvitationFilterRow,
  type AdminUserFilterRow,
  type RsvpFilterRow,
} from "../lib/dashboard/list-filters";
import type { GuestFilterSubject } from "../lib/dashboard/guest-utils";

function guest(overrides: Partial<GuestFilterSubject> = {}): GuestFilterSubject {
  return {
    delivery: "belum_dikirim",
    first_opened_at: null,
    hasRsvp: false,
    ...overrides,
  };
}

describe("countGuestsByFilter", () => {
  it("menghitung semua status sesuai GUEST_FILTERS", () => {
    const counts = countGuestsByFilter([
      guest(),
      guest({ delivery: "terkirim" }),
      guest({ delivery: "terkirim", first_opened_at: "2026-12-10T02:00:00Z" }),
      guest({
        delivery: "dibuka",
        first_opened_at: "2026-12-11T02:00:00Z",
        hasRsvp: true,
      }),
      guest({ delivery: "belum_dikirim", hasRsvp: true }),
    ]);

    assert.deepEqual(counts, {
      semua: 5,
      belum_dikirim: 2,
      terkirim: 2,
      dibuka: 2,
      belum_rsvp: 3,
      opened_no_rsvp: 1,
    });
  });

  it("mengembalikan nol untuk daftar kosong", () => {
    assert.deepEqual(countGuestsByFilter([]), {
      semua: 0,
      belum_dikirim: 0,
      terkirim: 0,
      dibuka: 0,
      belum_rsvp: 0,
      opened_no_rsvp: 0,
    });
  });
});

function rsvpRow(
  id: string,
  overrides: Partial<RsvpFilterRow> = {},
): RsvpFilterRow & { id: string } {
  return {
    id,
    event_id: "acara-a",
    attendance: "hadir",
    message: null,
    guest: { name: "Budi", title: "bapak" },
    ...overrides,
  };
}

describe("filterRsvpRows", () => {
  const rows = [
    rsvpRow("1", { message: "Siap datang" }),
    rsvpRow("2", {
      event_id: "acara-b",
      attendance: "tidak_hadir",
      guest: { name: "Siti", title: "ibu" },
      message: "Maaf berhalangan",
    }),
    rsvpRow("3", {
      event_id: "acara-a",
      attendance: "ragu",
      guest: [{ name: "Andi", title: "sdr" }],
      message: null,
    }),
    rsvpRow("4", { guest: null }),
  ];

  it("mengembalikan semua baris bila filter default", () => {
    assert.deepEqual(
      filterRsvpRows(rows, {}).map((row) => row.id),
      ["1", "2", "3", "4"],
    );
  });

  it("menyaring berdasarkan acara dan kehadiran", () => {
    assert.deepEqual(
      filterRsvpRows(rows, { eventId: "acara-b" }).map((row) => row.id),
      ["2"],
    );
    assert.deepEqual(
      filterRsvpRows(rows, { eventId: "acara-a", attendance: "ragu" }).map((row) => row.id),
      ["3"],
    );
  });

  it("mencari nama bergelar dan isi pesan tanpa peduli huruf besar", () => {
    assert.deepEqual(
      filterRsvpRows(rows, { query: "IBU SITI" }).map((row) => row.id),
      ["2"],
    );
    assert.deepEqual(
      filterRsvpRows(rows, { query: "  siap " }).map((row) => row.id),
      ["1"],
    );
    assert.deepEqual(
      filterRsvpRows(rows, { query: "andi" }).map((row) => row.id),
      ["3"],
    );
    assert.deepEqual(
      filterRsvpRows(rows, { query: "tidak ada" }).map((row) => row.id),
      [],
    );
  });
});

function invitationRow(
  overrides: Partial<AdminInvitationFilterRow> = {},
): AdminInvitationFilterRow {
  return {
    groom_nickname: "Rangga",
    bride_nickname: "Ayu",
    slug: "rangga-ayu",
    ownerEmail: "rangga@example.com",
    ownerName: "Rangga Pratama",
    status: "active",
    activated_at: "2026-12-01T00:00:00Z",
    deleted_at: null,
    ...overrides,
  };
}

describe("filterAdminInvitations", () => {
  const rows = [
    invitationRow(),
    invitationRow({
      groom_nickname: "Bima",
      bride_nickname: "Citra",
      slug: "bima-citra",
      ownerEmail: "bima@example.com",
      ownerName: null,
      status: "draft",
      activated_at: null,
    }),
    invitationRow({
      groom_nickname: "Dodi",
      bride_nickname: "Eka",
      slug: "arsip-1",
      status: "archived",
      activated_at: null,
      ownerEmail: "arsip@example.com",
      ownerName: "Tim Arsip",
    }),
    invitationRow({
      groom_nickname: "Fajar",
      bride_nickname: "Gita",
      slug: "hapus-1",
      status: "draft",
      deleted_at: "2026-12-20T00:00:00Z",
      ownerEmail: "hapus@example.com",
      ownerName: "Tim Hapus",
    }),
  ];

  it("mengembalikan semua baris tanpa filter", () => {
    assert.equal(filterAdminInvitations(rows, {}).length, 4);
  });

  it("menyaring status aktif, draf, arsip, dan dihapus", () => {
    assert.deepEqual(
      filterAdminInvitations(rows, { status: "aktif" }).map((row) => row.slug),
      ["rangga-ayu"],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, { status: "draf" }).map((row) => row.slug),
      ["bima-citra"],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, { status: "arsip" }).map((row) => row.slug),
      ["arsip-1"],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, { status: "dihapus" }).map((row) => row.slug),
      ["hapus-1"],
    );
  });

  it("menyaring paket lengkap dan draf gratis", () => {
    assert.deepEqual(
      filterAdminInvitations(rows, { pkg: "lengkap" }).map((row) => row.slug),
      ["rangga-ayu", "hapus-1"],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, { pkg: "gratis" }).map((row) => row.slug),
      ["bima-citra", "arsip-1"],
    );
  });

  it("mencari nama pasangan, slug, email, dan nama pemilik", () => {
    assert.deepEqual(
      filterAdminInvitations(rows, { query: "citra" }).map((row) => row.slug),
      ["bima-citra"],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, { query: "arsip@example" }).map((row) => row.slug),
      ["arsip-1"],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, { query: "Rangga Pratama" }).map((row) => row.slug),
      ["rangga-ayu"],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, { query: "rangga & ayu" }).map((row) => row.slug),
      ["rangga-ayu"],
    );
  });

  it("menggabungkan pencarian dengan status dan paket", () => {
    assert.deepEqual(
      filterAdminInvitations(rows, {
        query: "bima",
        status: "aktif",
      }).map((row) => row.slug),
      [],
    );
    assert.deepEqual(
      filterAdminInvitations(rows, {
        query: "bima",
        status: "draf",
        pkg: "gratis",
      }).map((row) => row.slug),
      ["bima-citra"],
    );
  });
});

function userRow(overrides: Partial<AdminUserFilterRow> = {}): AdminUserFilterRow {
  return {
    email: "user@example.com",
    fullName: "Pengguna Biasa",
    superadmin: false,
    ...overrides,
  };
}

describe("filterAdminUsers", () => {
  const rows = [
    userRow({ email: "admin@example.com", fullName: "Admin Satu", superadmin: true }),
    userRow({ email: "rangga@example.com", fullName: "Rangga Pratama" }),
    userRow({ email: "tanpa-nama@example.com", fullName: null }),
  ];

  it("menyaring peran superadmin dan pengguna", () => {
    assert.deepEqual(
      filterAdminUsers(rows, { role: "superadmin" }).map((row) => row.email),
      ["admin@example.com"],
    );
    assert.equal(filterAdminUsers(rows, { role: "pengguna" }).length, 2);
    assert.equal(filterAdminUsers(rows, {}).length, 3);
  });

  it("mencari email dan nama tanpa peduli huruf besar", () => {
    assert.deepEqual(
      filterAdminUsers(rows, { query: "RANGGA" }).map((row) => row.email),
      ["rangga@example.com"],
    );
    assert.deepEqual(
      filterAdminUsers(rows, { query: "tanpa-nama@" }).map((row) => row.email),
      ["tanpa-nama@example.com"],
    );
    assert.deepEqual(
      filterAdminUsers(rows, { query: "admin", role: "pengguna" }).map((row) => row.email),
      [],
    );
  });
});
