/**
 * Escaping RFC 4180 + netralisasi formula injection untuk ekspor CSV.
 *
 * Excel/Sheets mengeksekusi sel yang diawali `=`, `+`, `-`, `@`, TAB, atau CR.
 * Prefix apostrof membuat sel diperlakukan sebagai teks. BOM UTF-8 ditambahkan
 * di awal dokumen agar Excel Windows membaca aksen dan simbol dengan benar.
 */
export const CSV_BOM = "\uFEFF";

export const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function csvCell(value: string): string {
  const neutralized = CSV_FORMULA_PREFIX.test(value.trim()) ? `'${value}` : value;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }
  return neutralized;
}

export function csvDocument(lines: string[]): string {
  return `${CSV_BOM}${lines.join("\r\n")}`;
}
