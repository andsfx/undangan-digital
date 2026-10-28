import "dotenv/config";
import path from "node:path";
import { Client } from "pg";
import {
  buildVendorUpsertBatches,
  parseVendorsCsv,
} from "../lib/vendors/seed-sql";

const EXPECTED = 581;

async function main() {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString || connectionString.includes("CHANGE_ME")) {
    throw new Error("DIRECT_URL/DATABASE_URL belum diisi di .env");
  }

  const rows = parseVendorsCsv(
    path.join(process.cwd(), "prisma/data/vendors_seed.csv"),
  );
  if (rows.length !== EXPECTED) {
    throw new Error(`CSV berisi ${rows.length} baris, harusnya ${EXPECTED}`);
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const batches = buildVendorUpsertBatches(rows);
    for (const batch of batches) {
      await client.query(batch.text, batch.values);
    }

    const seeded = await client.query<{ count: number }>(
      `select count(*)::int as count
         from public.vendors
        where source in ('weddingku','instagram')`,
    );
    const duplicates = await client.query<{ count: number }>(
      `select count(*)::int as count
         from (
           select source_url
             from public.vendors
            where source_url is not null
            group by source_url
           having count(*) > 1
         ) d`,
    );
    const total = await client.query<{ count: number }>(
      "select count(*)::int as count from public.vendors",
    );

    console.log(`seed vendors: ${seeded.rows[0].count} (harus ${EXPECTED})`);
    console.log(`duplikat source_url: ${duplicates.rows[0].count} (harus 0)`);
    console.log(`total vendors di tabel: ${total.rows[0].count}`);

    if (seeded.rows[0].count !== EXPECTED) {
      throw new Error("jumlah vendor hasil seed tidak sesuai");
    }
    if (duplicates.rows[0].count !== 0) {
      throw new Error("ada source_url duplikat");
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});