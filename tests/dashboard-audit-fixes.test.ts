import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { nextDeliveryAfterMark } from "../lib/dashboard/delivery-utils";
import {
  countRemaining,
  countSent,
  selectActiveGuest,
  type SendQueueGuest,
} from "../lib/dashboard/send-queue-utils";
import { getDashboardBaseUrl } from "../lib/dashboard/url";

function guest(
  id: string,
  overrides: Partial<SendQueueGuest> = {},
): SendQueueGuest {
  return {
    id,
    phone: "081234567890",
    delivery: "belum_dikirim",
    ...overrides,
  };
}

describe("SendQueue saat prop guests menyusut setelah refresh", () => {
  it("memilih tamu aktif berikutnya berdasarkan id, bukan indeks yang bergeser", () => {
    const before = [guest("a"), guest("b"), guest("c")];
    assert.equal(selectActiveGuest(before, { localSent: new Set(), skippedIds: new Set() })?.id, "a");

    // Setelah refresh, tamu yang baru ditandai terkirim hilang dari prop.
    const after = [guest("b"), guest("c")];
    const active = selectActiveGuest(after, {
      localSent: new Set(["a"]),
      skippedIds: new Set(),
    });
    assert.equal(active?.id, "b");
    assert.equal(
      countRemaining(after, { localSent: new Set(["a"]), skippedIds: new Set() }),
      2,
    );
  });

  it("melewati tamu yang sudah lokal dikirim atau dilewati", () => {
    const list = [guest("a"), guest("b"), guest("c")];
    const active = selectActiveGuest(list, {
      localSent: new Set(["a"]),
      skippedIds: new Set(["b"]),
    });
    assert.equal(active?.id, "c");
    assert.equal(
      countRemaining(list, { localSent: new Set(["a"]), skippedIds: new Set(["b"]) }),
      1,
    );
  });

  it("mengabaikan tamu tanpa nomor WhatsApp valid atau sudah dibuka", () => {
    const list = [
      guest("tanpa-nomor", { phone: null }),
      guest("dibuka", { delivery: "dibuka" }),
      guest("siap"),
    ];
    assert.equal(
      selectActiveGuest(list, { localSent: new Set(), skippedIds: new Set() })?.id,
      "siap",
    );
  });
});

describe("countSent tidak menghitung ganda", () => {
  it("tamu yang sudah terkirim di server dan ada di localSent dihitung sekali", () => {
    const list = [
      guest("a", { delivery: "terkirim" }),
      guest("b", { delivery: "belum_dikirim" }),
    ];
    assert.equal(countSent(list, new Set(["a", "b"])), 2);
  });

  it("tamu dibuka dihitung terkirim dan tamu tanpa nomor tidak dihitung", () => {
    const list = [
      guest("a", { delivery: "dibuka" }),
      guest("b", { delivery: "terkirim" }),
      guest("c", { delivery: "belum_dikirim" }),
      guest("d", { delivery: "terkirim", phone: null }),
    ];
    assert.equal(countSent(list, new Set()), 2);
  });
});

describe("transisi status kirim tidak menurunkan dibuka", () => {
  it("markSent mempertahankan dibuka dan menaikkan status lain ke terkirim", () => {
    assert.equal(nextDeliveryAfterMark("dibuka"), "dibuka");
    assert.equal(nextDeliveryAfterMark("terkirim"), "terkirim");
    assert.equal(nextDeliveryAfterMark("belum_dikirim"), "terkirim");
  });

  it("bulkMarkSent hanya menyentuh baris belum_dikirim sehingga dibuka tidak turun", () => {
    const action = readFileSync(
      path.join(process.cwd(), "lib/dashboard/actions/guests.ts"),
      "utf8",
    );
    const start = action.indexOf("export async function bulkMarkSent");
    assert.notEqual(start, -1);
    const end = action.indexOf("export async function importGuestsCsv");
    const body = action.slice(start, end);
    assert.match(body, /\.update\(\{ delivery: "terkirim", sent_at:/);
    assert.match(body, /\.eq\("delivery", "belum_dikirim"\)/);
    assert.doesNotMatch(body, /delivery: "dibuka"/);
  });
});

describe("getDashboardBaseUrl", () => {
  function withEnv<T>(values: Record<string, string | undefined>, run: () => T): T {
    const previous = new Map<string, string | undefined>();
    for (const key of Object.keys(values)) {
      previous.set(key, process.env[key]);
      if (values[key] === undefined) delete process.env[key];
      else process.env[key] = values[key];
    }
    try {
      return run();
    } finally {
      for (const [key, value] of previous) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }

  it("memprioritaskan NEXT_PUBLIC_BASE_URL", () => {
    assert.equal(
      withEnv(
        {
          NEXT_PUBLIC_BASE_URL: "https://undangan.example",
          VERCEL_PROJECT_PRODUCTION_URL: "vowed.vercel.app",
        },
        getDashboardBaseUrl,
      ),
      "https://undangan.example",
    );
  });

  it("memakai VERCEL_PROJECT_PRODUCTION_URL bila NEXT_PUBLIC_BASE_URL kosong", () => {
    assert.equal(
      withEnv(
        {
          NEXT_PUBLIC_BASE_URL: undefined,
          VERCEL_PROJECT_PRODUCTION_URL: "vowed.vercel.app",
        },
        getDashboardBaseUrl,
      ),
      "https://vowed.vercel.app",
    );
  });

  it("jatuh ke localhost:3000 bila keduanya tidak diisi", () => {
    assert.equal(
      withEnv(
        {
          NEXT_PUBLIC_BASE_URL: undefined,
          VERCEL_PROJECT_PRODUCTION_URL: undefined,
        },
        getDashboardBaseUrl,
      ),
      "http://localhost:3000",
    );
  });
});

describe("migrasi superadmin duplication", () => {
  const migration = readFileSync(
    path.join(
      process.cwd(),
      "prisma/migrations/20261229010000_superadmin_duplication/migration.sql",
    ),
    "utf8",
  );
  const mediaAction = readFileSync(
    path.join(process.cwd(), "lib/dashboard/actions/media.ts"),
    "utf8",
  );

  it("memeriksa platform_admins untuk p_actor pada invitation_duplication_snapshot", () => {
    const fnStart = migration.indexOf("invitation_duplication_snapshot");
    assert.notEqual(fnStart, -1);
    const body = migration.slice(fnStart);
    assert.match(body, /from public\.platform_admins where user_id = p_actor/);
    assert.match(body, /invitation_members/);
  });

  it("menyalin baris media dan moveMedia membatasi urutan per kind", () => {
    assert.match(
      migration,
      /'media', coalesce\(\(select jsonb_agg\(to_jsonb\(m\) order by m\.id\) from public\.media m where invitation_id = p_source\)/,
    );
    const moveStart = mediaAction.indexOf("export async function moveMedia");
    assert.notEqual(moveStart, -1);
    const moveBody = mediaAction.slice(moveStart);
    assert.match(moveBody, /\.eq\("kind", current\.kind\)/);
  });
});
