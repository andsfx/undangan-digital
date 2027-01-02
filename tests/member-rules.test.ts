import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  changeRoleError,
  inviteIsOpen,
  normalizeInviteEmail,
  removeMemberError,
  type TeamMember,
} from "../lib/dashboard/member-rules";

const actor = "11111111-1111-4111-8111-111111111111";
const partner = "22222222-2222-4222-8222-222222222222";
const panitia = "33333333-3333-4333-8333-333333333333";
const superadmin = "99999999-9999-4999-8999-999999999999";

const members: TeamMember[] = [
  { user_id: actor, role: "owner" },
  { user_id: partner, role: "editor" },
  { user_id: panitia, role: "viewer" },
];

describe("normalizeInviteEmail", () => {
  it("menurunkan huruf dan memangkas spasi", () => {
    assert.equal(normalizeInviteEmail("  Pasangan@Example.COM "), "pasangan@example.com");
  });

  it("menolak alamat yang tidak berbentuk email", () => {
    assert.equal(normalizeInviteEmail("bukan-email"), null);
    assert.equal(normalizeInviteEmail("a@b"), null);
    assert.equal(normalizeInviteEmail(""), null);
  });
});

describe("changeRoleError", () => {
  it("mengizinkan superadmin terverifikasi tanpa keanggotaan, tetap melindungi pemilik", () => {
    assert.equal(changeRoleError(superadmin, partner, "viewer", members, { isSuperadmin: true }), null);
    assert.match(String(changeRoleError(superadmin, actor, "viewer", members, { isSuperadmin: true })), /pemilik/);
    assert.match(String(changeRoleError(superadmin, partner, "viewer", members, { isSuperadmin: false })), /Hanya pemilik/);
  });

  it("mengizinkan owner mengubah editor menjadi viewer", () => {
    assert.equal(changeRoleError(actor, partner, "viewer", members), null);
  });

  it("menolak mengubah akses sendiri", () => {
    assert.match(String(changeRoleError(actor, actor, "viewer", members)), /sendiri/);
  });

  it("menolak peran owner dan peran tak dikenal", () => {
    assert.match(String(changeRoleError(actor, partner, "owner", members)), /tidak dikenal/);
    assert.match(String(changeRoleError(actor, partner, "admin", members)), /tidak dikenal/);
  });

  it("menolak peran yang tidak berubah", () => {
    assert.match(String(changeRoleError(actor, partner, "editor", members)), /sudah sama/);
  });

  it("menolak target yang bukan anggota", () => {
    assert.match(
      String(changeRoleError(actor, "99999999-9999-4999-8999-999999999999", "viewer", members)),
      /tidak ditemukan/,
    );
  });

  it("menolak editor mengubah peran anggota lain", () => {
    assert.match(String(changeRoleError(partner, panitia, "editor", members)), /Hanya pemilik/);
  });

  it("menolak aktor yang bukan anggota", () => {
    assert.match(
      String(changeRoleError("99999999-9999-4999-8999-999999999999", panitia, "editor", members)),
      /Hanya pemilik/,
    );
  });
});

describe("removeMemberError", () => {
  it("mengizinkan superadmin terverifikasi menghapus anggota tanpa menghapus pemilik atau diri sendiri", () => {
    assert.equal(removeMemberError(superadmin, partner, members, { isSuperadmin: true }), null);
    assert.match(String(removeMemberError(superadmin, actor, members, { isSuperadmin: true })), /pemilik/);
    assert.match(String(removeMemberError(superadmin, superadmin, [...members, { user_id: superadmin, role: "editor" }], { isSuperadmin: true })), /sendiri/);
    assert.match(String(removeMemberError(superadmin, partner, members)), /Hanya pemilik/);
  });

  it("mengizinkan owner menghapus panitia", () => {
    assert.equal(removeMemberError(actor, panitia, members), null);
  });

  it("menolak menghapus diri sendiri", () => {
    assert.match(String(removeMemberError(actor, actor, members)), /sendiri/);
  });

  it("menolak editor menghapus anggota lain", () => {
    assert.match(String(removeMemberError(partner, panitia, members)), /Hanya pemilik/);
  });

  it("menolak target yang bukan anggota", () => {
    assert.match(
      String(removeMemberError(actor, "99999999-9999-4999-8999-999999999999", members)),
      /tidak ditemukan/,
    );
  });

  it("melindungi akses pemilik lain", () => {
    assert.match(String(removeMemberError(actor, partner, [
      { user_id: actor, role: "owner" },
      { user_id: partner, role: "owner" },
    ])), /pemilik/);
  });
});

describe("inviteIsOpen", () => {
  const now = new Date("2026-12-10T00:00:00Z");

  it("terbuka sebelum tenggat dan belum diterima", () => {
    assert.equal(
      inviteIsOpen({ accepted_at: null, expires_at: "2026-12-11T00:00:00Z" }, now),
      true,
    );
  });

  it("tertutup setelah diterima atau lewat tenggat", () => {
    assert.equal(
      inviteIsOpen(
        { accepted_at: "2026-12-09T00:00:00Z", expires_at: "2026-12-11T00:00:00Z" },
        now,
      ),
      false,
    );
    assert.equal(
      inviteIsOpen({ accepted_at: null, expires_at: "2026-12-09T00:00:00Z" }, now),
      false,
    );
  });

  it("tertutup tepat pada waktu tenggat", () => {
    assert.equal(
      inviteIsOpen({ accepted_at: null, expires_at: "2026-12-10T00:00:00Z" }, now),
      false,
    );
  });
});
