import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

export type VendorSeedRow = {
  name: string;
  category: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  rating: string | null;
  review_count: number;
  description: string | null;
  price_note: string | null;
  source: string;
  source_url: string;
};

const CATEGORIES: Record<string, true> = {
  dekorasi: true,
  dokumentasi: true,
  catering: true,
  makeup: true,
  venue: true,
  lainnya: true,
};

const SOURCES: Record<string, true> = {
  weddingku: true,
  instagram: true,
  manual: true,
};

const COLUMNS = [
  "name",
  "category",
  "city",
  "address",
  "phone",
  "email",
  "instagram",
  "rating",
  "review_count",
  "description",
  "price_note",
  "source",
  "source_url",
] as const;

const UPDATABLE = COLUMNS.filter((c) => c !== "source_url");

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function integer(value: unknown, fallback: number): number {
  const raw = text(value);
  if (raw === null) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseVendorsCsv(file: string): VendorSeedRow[] {
  const raw = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const records = parse(raw, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: false,
  }) as Record<string, string>[];

  return records.map((record, index) => {
    const line = index + 2; // header = baris 1
    const name = text(record.name);
    const category = text(record.category);
    const source = text(record.source);
    const sourceUrl = text(record.source_url);

    if (!name) throw new Error(`baris ${line}: name kosong`);
    if (!category || CATEGORIES[category] !== true) {
      throw new Error(`baris ${line}: category tidak dikenal: ${category}`);
    }
    if (!source || SOURCES[source] !== true) {
      throw new Error(`baris ${line}: source tidak dikenal: ${source}`);
    }
    if (!sourceUrl) throw new Error(`baris ${line}: source_url kosong`);

    const rating = text(record.rating);
    if (rating !== null) {
      const value = Number(rating);
      if (!Number.isFinite(value) || value < 0 || value > 5) {
        throw new Error(`baris ${line}: rating di luar 0-5: ${rating}`);
      }
    }

    return {
      name,
      category,
      city: text(record.city),
      address: text(record.address),
      phone: text(record.phone),
      email: text(record.email),
      instagram: text(record.instagram),
      rating,
      review_count: integer(record.review_count, 0),
      description: text(record.description),
      price_note: text(record.price_note),
      source,
      source_url: sourceUrl,
    };
  });
}

/**
 * Upsert idempoten. Konflik di source_url (unique parsial) -> update kolom data,
 * status/created_by/deleted_at milik user tidak ditimpa.
 */
export function buildVendorUpsertBatches(
  rows: VendorSeedRow[],
  batchSize = 200,
): { text: string; values: unknown[] }[] {
  const batches: { text: string; values: unknown[] }[] = [];

  for (let start = 0; start < rows.length; start += batchSize) {
    const chunk = rows.slice(start, start + batchSize);
    const values: unknown[] = [];
    const tuples = chunk.map((row) => {
      const placeholders = COLUMNS.map((column) => {
        values.push(row[column]);
        return `$${values.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });

    const text = `
      insert into public.vendors (${COLUMNS.join(", ")})
      values ${tuples.join(", ")}
      on conflict (source_url) where source_url is not null
      do update set ${UPDATABLE.map((c) => `${c} = excluded.${c}`).join(", ")}
    `;

    batches.push({ text, values });
  }

  return batches;
}