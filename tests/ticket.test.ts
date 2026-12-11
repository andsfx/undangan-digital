import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ticketFileName, ticketLines, type TicketFields } from "../lib/invitation/ticket";

const ticket: TicketFields = {
  coupleLabel: "Rangga & Ayu", dateLabel: "29 Januari 2027", timeLabel: "08.00 WIB",
  guestLabel: "Keluarga Budi", eventLabel: "Akad Nikah", venueLabel: "Balai Kartini",
  seats: 4, code: "rangga-ayu:keluarga-budi",
};

describe("e-tiket personal", () => {
  it("memuat acara, waktu, lokasi, nama, dan kuota sesuai tamu", () => {
    assert.deepEqual(ticketLines(ticket), [
      { label: "Tamu", value: "Keluarga Budi" },
      { label: "Tanggal", value: "29 Januari 2027" },
      { label: "Waktu", value: "08.00 WIB" },
      { label: "Acara", value: "Akad Nikah" },
      { label: "Gerbang", value: "Balai Kartini" },
      { label: "Kursi", value: "4 orang" },
    ]);
  });
  it("tidak mencetak null untuk lokasi dan kursi yang belum diisi", () => {
    assert.deepEqual(ticketLines({ ...ticket, venueLabel: null, seats: null }).slice(-2), [
      { label: "Gerbang", value: "Menyusul" }, { label: "Kursi", value: "Menyusul" },
    ]);
  });
  it("membuat nama PNG aman untuk nama panjang, karakter path, dan non-Latin", () => {
    assert.equal(ticketFileName("Rangga / Ayu", "Budi\\Keluarga"), "e-ticket-rangga-ayu-budi-keluarga.png");
    assert.equal(ticketFileName("王", "李"), "e-ticket-tamu.png");
    assert.equal(ticketFileName("a".repeat(200), "b"), `e-ticket-${"a".repeat(60)}.png`);
  });
});
