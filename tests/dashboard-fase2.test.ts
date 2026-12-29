import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatFileSize,
  giftKindFields,
  normalizeGiftKind,
  parseMediaKindFilter,
  supportsQris,
} from "../lib/dashboard/ui-utils";

describe("formatFileSize", () => {
  it("menampilkan byte, KB, dan MB dengan ringkas", () => {
    assert.equal(formatFileSize(0), "0 B");
    assert.equal(formatFileSize(900), "900 B");
    assert.equal(formatFileSize(1024), "1 KB");
    assert.equal(formatFileSize(1536), "1.5 KB");
    assert.equal(formatFileSize(150 * 1024), "150 KB");
    assert.equal(formatFileSize(1024 * 1024), "1 MB");
    assert.equal(formatFileSize(2.5 * 1024 * 1024), "2.5 MB");
  });

  it("mengembalikan tanda hubung untuk nilai tidak valid", () => {
    assert.equal(formatFileSize(-1), "—");
    assert.equal(formatFileSize(Number.NaN), "—");
  });
});

describe("parseMediaKindFilter", () => {
  it("menerima filter yang dikenal, termasuk dari query array", () => {
    assert.equal(parseMediaKindFilter("couple"), "couple");
    assert.equal(parseMediaKindFilter(["story", "gallery"]), "story");
    assert.equal(parseMediaKindFilter("all"), "all");
  });

  it("jatuh ke 'all' untuk nilai asing atau kosong", () => {
    assert.equal(parseMediaKindFilter(undefined), "all");
    assert.equal(parseMediaKindFilter(""), "all");
    assert.equal(parseMediaKindFilter("cover"), "all");
    assert.equal(parseMediaKindFilter("../../etc"), "all");
  });
});

describe("field hadiah per jenis", () => {
  it("menyembunyikan rekening dan menampilkan alamat untuk hadiah alamat", () => {
    const fields = giftKindFields("alamat");
    assert.equal(fields.showAccount, false);
    assert.equal(fields.showAddress, true);
    assert.equal(fields.providerLabel, "Nama penerima / lokasi");
  });

  it("menampilkan rekening dan menyembunyikan alamat untuk bank/e-wallet", () => {
    for (const kind of ["bank", "ewallet"]) {
      const fields = giftKindFields(kind);
      assert.equal(fields.showAccount, true);
      assert.equal(fields.showAddress, false);
      assert.equal(fields.providerLabel, "Nama bank / e-wallet");
    }
  });

  it("normalisasi jenis asing ke bank dan QRIS hanya untuk rekening/e-wallet", () => {
    assert.equal(normalizeGiftKind("alamat"), "alamat");
    assert.equal(normalizeGiftKind("ewallet"), "ewallet");
    assert.equal(normalizeGiftKind("lainnya"), "bank");
    assert.equal(normalizeGiftKind(null), "bank");
    assert.equal(supportsQris("alamat"), false);
    assert.equal(supportsQris("bank"), true);
    assert.equal(supportsQris("ewallet"), true);
  });
});
