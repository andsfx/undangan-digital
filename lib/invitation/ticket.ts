/**
 * Helper murni untuk kartu e-ticket. Dipisah dari komponen canvas supaya
 * susunan baris dan nama berkas bisa diuji tanpa DOM.
 */

export interface TicketFields {
  coupleLabel: string;
  dateLabel: string;
  timeLabel: string;
  guestLabel: string;
  eventLabel: string;
  venueLabel: string | null;
  seats: number | null;
  code: string;
}

export interface TicketLine {
  label: string;
  value: string;
}

/** Nama berkas aman: huruf kecil, tanpa karakter yang ditolak filesystem. */
export function ticketFileName(coupleLabel: string, guestLabel: string): string {
  const slug = `${coupleLabel}-${guestLabel}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `e-ticket-${slug || "tamu"}.png`;
}

/** Baris ringkas yang dicetak di kartu, urut sesuai tampilan tiket. */
export function ticketLines(fields: TicketFields): TicketLine[] {
  return [
    { label: "Tamu", value: fields.guestLabel },
    { label: "Tanggal", value: fields.dateLabel },
    { label: "Waktu", value: fields.timeLabel },
    { label: "Acara", value: fields.eventLabel },
    { label: "Gerbang", value: fields.venueLabel ?? "Menyusul" },
    { label: "Kursi", value: fields.seats ? `${fields.seats} orang` : "Menyusul" },
  ];
}

