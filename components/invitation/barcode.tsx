/**
 * Barcode dekoratif yang deterministik: nilai yang sama selalu menghasilkan
 * pola yang sama di server dan klien, jadi tidak ada hydration mismatch.
 * Tidak dipakai untuk memindai apa pun — ini bagian dari bahasa visual tiket.
 */

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Pola lebar bar yang sama dengan render DOM; dipakai juga oleh e-ticket. */
export function barcodeWidths(value: string, count: number): number[] {
  let state = fnv1a(value) || 1;
  const widths: number[] = [];
  for (let index = 0; index < count; index += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const step = (state >>> 0) % 3;
    widths.push(step === 0 ? 1 : step === 1 ? 2 : 3);
  }
  return widths;
}

export function Barcode({
  value,
  count = 44,
  className,
}: {
  value: string;
  count?: number;
  className?: string;
}) {
  const widths = barcodeWidths(value, count);

  return (
    <span className={className ? `inv-barcode ${className}` : "inv-barcode"} aria-hidden="true">
      {widths.map((width, index) => (
        <i key={index} style={{ width: `${width}px` }} />
      ))}
    </span>
  );
}

/** Kode bokking ringkas untuk dicetak di bawah barcode. */
export function boardingCode(value: string): string {
  const hash = fnv1a(value).toString(16).toUpperCase().padStart(8, "0");
  return `BP ${hash.slice(0, 4)} ${hash.slice(4, 8)}`;
}
