import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { it } from "node:test";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";
import { loadDashboardStats } from "../lib/dashboard/stats";

const require = createRequire(import.meta.url);
const invitationId = "abcdefab-abcd-4abc-8abc-abcdefabcdef";
const secondId = "fedcbafe-dcba-4fed-8fed-fedcbafedcba";

function statsClient(failLater = false) {
  const tables = {
    guests: Array.from({ length: 1201 }, (_, i) => ({ id: String(i).padStart(5, "0"), invitation_id: i < 1101 ? invitationId : secondId })),
    rsvp: Array.from({ length: 2202 }, (_, i) => ({ id: String(i).padStart(5, "0"), guest_id: String(Math.floor(i / 2)), guest: { invitation_id: invitationId, deleted_at: null } })),
    events: [
      { id: "00000", invitation_id: invitationId, starts_at: "2027-03-02T12:00:00+07:00" },
      { id: "00001", invitation_id: invitationId, starts_at: "2027-03-02T08:00:00Z" },
      { id: "00002", invitation_id: secondId, starts_at: "2027-05-02T00:00:00Z" },
    ],
  };
  return createClient("https://stats.invalid", "local-test-only", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const table = url.pathname.split("/").at(-1) as keyof typeof tables;
      const cursor = url.searchParams.get("id")?.slice(3);
      assert.equal(url.searchParams.get("order"), "id.asc");
      assert.equal(url.searchParams.has("offset"), false);
      if (failLater && table === "guests" && cursor) {
        return Response.json({ message: "Halaman selanjutnya gagal" }, { status: 400 });
      }
      return Response.json(tables[table].filter((row) => !cursor || row.id > cursor).slice(0, 137));
    } },
  });
}

it("ringkasan dashboard menghitung semua halaman dan RSVP unik per undangan", async () => {
  const result = await loadDashboardStats(statsClient(), [invitationId, secondId]);
  assert.equal(result.error, null);
  assert.deepEqual(result.data?.get(invitationId), { guestCount: 1101, rsvpCount: 1101, nextEvent: "2027-03-02T12:00:00+07:00" });
  assert.deepEqual(result.data?.get(secondId), { guestCount: 100, rsvpCount: 0, nextEvent: "2027-05-02T00:00:00Z" });
});

it("ringkasan membuang seluruh hitungan parsial bila halaman berikutnya gagal", async () => {
  const result = await loadDashboardStats(statsClient(true), [invitationId, secondId]);
  assert.equal(result.data, null);
  assert.equal(result.error?.message, "Halaman selanjutnya gagal");
});

function loadModule(file: string, overrides: Record<string, unknown>) {
  const source = ts.transpileModule(readFileSync(path.resolve(file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const output = { exports: {} as Record<string, (...args: unknown[]) => Promise<unknown>> };
  new Function("require", "module", "exports", source)((name: string) => {
    if (name in overrides) return overrides[name];
    if (name.startsWith("@/")) return require(path.resolve(name.slice(2) + ".ts"));
    return require(name);
  }, output, output.exports);
  return output.exports;
}

for (const [file, action, type, bytes] of [
  ["lib/dashboard/actions/media.ts", "uploadMedia", "image/jpeg", [0xff, 0xd8, 0xff]],
  ["lib/dashboard/actions/settings.ts", "uploadCover", "image/jpeg", [0xff, 0xd8, 0xff]],
  ["lib/dashboard/actions/settings.ts", "uploadMusic", "audio/mpeg", [0x49, 0x44, 0x33]],
] as const) {
  it(`${action} memakai path kanonis ketika ID formulir kapital`, async () => {
    const uploaded: string[] = [];
    const row = { id: invitationId, music_track_path: null, cover_photo_path: null };
    const query = {
      select: () => query, eq: () => query, insert: () => query, update: () => query,
      maybeSingle: async () => ({ data: row, error: null }),
    };
    const client = { from: () => query, storage: { from: () => ({
      upload: async (storagePath: string) => { uploaded.push(storagePath); return { error: null }; },
      remove: async () => ({ error: null }),
    }) } };
    const actions = loadModule(file, {
      "next/cache": { revalidatePath() {} },
      "@/lib/supabase/server": { createServerClient: async () => client },
      "./shared": {
        authorize: async (id: string) => { assert.equal(id, invitationId); return null; },
        field: (form: FormData, name: string) => form.get(name) ?? "",
        loadSlug: async () => "test", revalidateInvitation() {},
        toNullable: (value: string) => value || null, parseOptionalInteger: (value: string) => value === "" ? null : Number(value),
      },
    });
    const form = new FormData();
    form.set("invitationId", invitationId.toUpperCase());
    form.set("file", new File([new Uint8Array(bytes)], "test.file", { type }));
    const result = await actions[action]({}, form) as { ok: boolean };
    assert.equal(result.ok, true);
    assert.equal(uploaded.length, 1);
    assert.ok(uploaded[0].startsWith(`${invitationId}/`));
  });
}

it("preview menerima UUID route kapital tanpa menerima undangan lain", async () => {
  let loadedId = invitationId;
  const query = { select: () => query, eq: () => query, is: () => query, order: async () => ({ data: [], error: null }), maybeSingle: async () => ({ data: { id: invitationId, slug: "example", status: "active", deleted_at: null }, error: null }) };
  const page = loadModule("app/(preview)/dashboard/[invitationId]/preview/page.tsx", {
    "next/navigation": { notFound: () => { throw new Error("NOT_FOUND"); } },
    "@/components/invitation/invitation-view": { InvitationView() {} },
    "@/lib/dashboard/guard": { requireMembership: async () => ({ role: "owner" }) },
    "@/lib/invitation/load": { loadInvitation: async () => ({ id: loadedId }), loadGuestInvitation: async () => null },
    "@/lib/supabase/server": { createServerClient: async () => ({ from: () => query }) },
    "./preview-toolbar": { PreviewToolbar() {} },
  }).default;
  const props = { params: Promise.resolve({ invitationId: invitationId.toUpperCase() }), searchParams: Promise.resolve({ mode: "umum", embed: "1" }) };
  assert.ok(await page(props));
  loadedId = secondId;
  await assert.rejects(page(props), /NOT_FOUND/);
});
