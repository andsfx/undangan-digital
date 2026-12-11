import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  lastWibDays,
  viewDayLabel,
  wibDateKey,
  wibDayStart,
} from "../lib/dashboard/views";

const NOW = new Date("2026-12-10T03:00:00Z"); // 10:00 WIB, 10 Des 2026

describe("wibDateKey", () => {
  it("memakai batas tengah malam Asia/Jakarta, bukan UTC", () => {
    assert.equal(wibDateKey("2026-12-09T16:59:00Z"), "2026-12-09");
    assert.equal(wibDateKey("2026-12-09T17:00:00Z"), "2026-12-10");
  });
});

describe("lastWibDays", () => {
  it("mengembalikan hari terlama lebih dulu dan berakhir di hari ini", () => {
    assert.deepEqual(lastWibDays(3, NOW), ["2026-12-08", "2026-12-09", "2026-12-10"]);
  });

  it("menggeser bulan dan tahun dengan benar", () => {
    assert.deepEqual(lastWibDays(2, new Date("2027-01-01T02:00:00Z")), [
      "2026-12-31",
      "2027-01-01",
    ]);
  });
});

describe("wibDayStart", () => {
  it("membatasi query tepat di tengah malam WIB", () => {
    const start = wibDayStart("2026-12-10");
    assert.equal(start.toISOString(), "2026-12-09T17:00:00.000Z");
    assert.equal(wibDateKey(new Date(start.getTime() - 1)), "2026-12-09");
    assert.equal(wibDateKey(start), "2026-12-10");
  });

  it("membatasi pergantian tahun tanpa bergantung zona server", () => {
    assert.equal(wibDayStart("2027-01-01").toISOString(), "2026-12-31T17:00:00.000Z");
  });
});

describe("viewDayLabel", () => {
  it("memberi label Indonesia untuk tanggal WIB", () => {
    assert.equal(viewDayLabel("2026-12-08"), "Sel, 8 Des");
    assert.equal(viewDayLabel("2026-12-10"), "Kam, 10 Des");
  });
});
