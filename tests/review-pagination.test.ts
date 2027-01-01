import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { it } from "node:test";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";
import { readAllRows } from "../lib/supabase/pagination";

const require = createRequire(import.meta.url);
const invitationId = "11111111-1111-4111-8111-111111111111";
const answers = Array.from({ length: 1200 }, (_, index) => ({
  id: String(index).padStart(5, "0"),
  event_id: index % 2 === 0 ? "akad" : "resepsi",
  attendance: "hadir",
  pax_count: 2,
  message: null,
  updated_at: "2027-01-01T01:00:00Z",
  guest: { name: "Tamu " + (Math.floor(index / 2) + 1), title: "tanpa_gelar", deleted_at: null },
}));

type Answer = typeof answers[number];

function api(pageLimit: number, options: {
  failAfterId?: string;
  beforePage?: (rows: Answer[], requestIndex: number) => void;
} = {}) {
  const cursors: (string | null)[] = [];
  const currentAnswers = structuredClone(answers);
  const client = createClient("https://pagination.invalid", "local-test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        if (url.pathname.endsWith("/invitations")) {
          return Response.json({ id: invitationId, slug: "lengkap" });
        }
        assert.equal(url.searchParams.get("order"), "id.asc");
        assert.equal(url.searchParams.has("offset"), false, "keyset requests must not use offsets");
        const idFilter = url.searchParams.get("id");
        if (idFilter !== null) assert.ok(idFilter.startsWith("gt."));
        const cursor = idFilter?.slice(3) ?? null;
        const limit = Math.min(Number(url.searchParams.get("limit") ?? 1000), pageLimit);
        if (url.pathname.endsWith("/events")) {
          const events = [{ id: "akad", title: "Akad" }, { id: "resepsi", title: "Resepsi" }];
          return Response.json(events.filter((row) => cursor === null || row.id > cursor).slice(0, limit));
        }
        assert.ok(url.pathname.endsWith("/rsvp"));
        assert.match(url.searchParams.get("select") ?? "", /^(?:\*|id,)/);
        cursors.push(cursor);
        if (options.failAfterId !== undefined && cursor !== null && cursor >= options.failAfterId) {
          return Response.json({ message: "Halaman berikutnya gagal", code: "XX000" }, { status: 400 });
        }
        options.beforePage?.(currentAnswers, cursors.length);
        return Response.json(currentAnswers
          .filter((row) => cursor === null || row.id > cursor)
          .sort((left, right) => left.id.localeCompare(right.id))
          .slice(0, limit));
      },
    },
  });
  return { client, cursors };
}

type ExportRoute = (request: Request, context: {
  params: Promise<{ invitationId: string }>;
}) => Promise<Response>;

function exportRoute(client: ReturnType<typeof api>["client"]): ExportRoute {
  const source = readFileSync(path.resolve("app/dashboard/[invitationId]/rsvp/export/route.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiledModule = { exports: {} as { GET: ExportRoute } };
  const load = (name: string) => {
    if (name === "@/lib/dashboard/guard") return { requireMembership: async () => ({ role: "owner" }) };
    if (name === "@/lib/supabase/server") return { createServerClient: async () => client };
    if (name.startsWith("@/")) return require(path.resolve(name.slice(2) + ".ts"));
    return require(name);
  };
  new Function("require", "module", "exports", compiled)(load, compiledModule, compiledModule.exports);
  return compiledModule.exports.GET;
}

it("membaca seluruh RSVP meski batas API lebih kecil dari ukuran halaman", async () => {
  const { client, cursors } = api(137);
  const result = await readAllRows((afterId, pageSize) => {
    const query = client.from("rsvp").select("*").order("id").limit(pageSize);
    return afterId === null ? query : query.gt("id", afterId);
  });
  assert.equal(result.error, null);
  assert.deepEqual(result.data, answers);
  assert.deepEqual(cursors.slice(0, 3), [null, "00136", "00273"]);
  assert.equal(cursors.at(-1), "01199");
});

it("membuang hasil parsial bila halaman selanjutnya gagal", async () => {
  const { client } = api(500, { failAfterId: "00499" });
  const result = await readAllRows((afterId, pageSize) => {
    const query = client.from("rsvp").select("*").order("id").limit(pageSize);
    return afterId === null ? query : query.gt("id", afterId);
  });
  assert.equal(result.data, null);
  assert.equal(result.error?.message, "Halaman berikutnya gagal");
});

it("penghapusan baris yang sudah dibaca tidak menggeser halaman berikutnya", async () => {
  const { client } = api(500, {
    beforePage(rows, requestIndex) {
      if (requestIndex === 2) rows.splice(0, 1);
    },
  });
  const result = await readAllRows((afterId, pageSize) => {
    const query = client.from("rsvp").select("*").order("id").limit(pageSize);
    return afterId === null ? query : query.gt("id", afterId);
  });
  assert.equal(result.error, null);
  assert.deepEqual(result.data?.map((row) => row.id), answers.map((row) => row.id));
});

it("menolak halaman API yang mengulang kursor agar hasil tidak diam-diam berulang", async () => {
  let calls = 0;
  const result = await readAllRows(async () => {
    calls += 1;
    assert.ok(calls <= 2, "pagination must stop when the API repeats its cursor");
    return { data: [{ id: "00001" }], error: null };
  });
  assert.equal(calls, 2);
  assert.equal(result.data, null);
  assert.ok(result.error);
});

it("ekspor mencakup 600 tamu, 1200 jawaban, dan seluruh jumlah katering", async () => {
  const { client } = api(211);
  const response = await exportRoute(client)(new Request("https://invitation.invalid/export"), {
    params: Promise.resolve({ invitationId }),
  });
  assert.equal(response.status, 200);
  const lines = (await response.text()).split("\r\n");
  assert.equal(lines.length, 1201);
  assert.equal(lines.slice(1).reduce((total, line) => total + Number(line.split(",")[3]), 0), 2400);
  assert.match(lines.at(-1)!, /^Tamu 600,Resepsi,Hadir,2,/);
});

it("ekspor tidak mengirim CSV parsial ketika kedua query gagal di halaman kedua", async () => {
  const { client } = api(500, { failAfterId: "00499" });
  const response = await exportRoute(client)(new Request("https://invitation.invalid/export"), {
    params: Promise.resolve({ invitationId }),
  });
  assert.equal(response.status, 500);
  assert.equal(await response.text(), "Gagal membaca RSVP.");
});

it("perubahan jawaban di antara halaman tidak melewatkan atau menggandakan RSVP", async () => {
  let updated = false;
  const { client } = api(500, {
    beforePage(rows, requestIndex) {
      if (requestIndex === 2) {
        rows[1100].updated_at = "2027-02-01T01:00:00Z";
        updated = true;
      }
    },
  });
  const response = await exportRoute(client)(new Request("https://invitation.invalid/export"), {
    params: Promise.resolve({ invitationId }),
  });
  assert.equal(response.status, 200);
  assert.equal(updated, true);
  const lines = (await response.text()).split("\r\n").slice(1);
  const identities = lines.map((line) => line.split(",").slice(0, 2).join(","));
  const expectedIdentities = answers.map((row) => row.guest.name + "," + (row.event_id === "akad" ? "Akad" : "Resepsi"));
  assert.equal(lines.length, answers.length);
  assert.equal(new Set(identities).size, answers.length);
  assert.deepEqual(new Set(identities), new Set(expectedIdentities));
  assert.equal(lines.reduce((total, line) => total + Number(line.split(",")[3]), 0), 2400);
  assert.match(lines[0], /^Tamu 551,Akad,Hadir,2,/);
});
