import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { safeNextPath } from "../lib/auth/next-path";
import { checkAuthRateLimits } from "../lib/auth/rate-limit";
import { resetRateLimitBuckets } from "../lib/http/rate-limit";
import { loadInvitation } from "../lib/invitation/load";
import { isInvitationMediaPath, isInvitationMusicPath } from "../lib/invitation/media-path";

const invitationId = "11111111-1111-4111-8111-111111111111";
const foreignId = "22222222-2222-4222-8222-222222222222";
const ownerId = "33333333-3333-4333-8333-333333333333";
const objectId = "44444444-4444-4444-8444-444444444444";

function useLocalLimits(t: TestContext) {
  const originalEnv = process.env;
  process.env = { ...originalEnv };
  for (const key of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"]) {
    delete process.env[key];
  }
  resetRateLimitBuckets();
  t.after(() => {
    process.env = originalEnv;
    resetRateLimitBuckets();
  });
}

describe("tujuan redirect setelah normalisasi", () => {
  it("menolak karakter kontrol dan tujuan yang berubah origin", () => {
    for (const next of ["/\t/outside.invalid", "/\n/outside.invalid", "/\r/outside.invalid", "/dashboard\u0000", "/dashboard\u007f", "/\\outside.invalid", "/folder/..//outside.invalid", "/%2e//outside.invalid"]) {
      assert.equal(safeNextPath(next), "/dashboard", JSON.stringify(next));
    }
    assert.equal(safeNextPath("/guests/../dashboard?tab=rsvp#jawaban"), "/dashboard?tab=rsvp#jawaban");
    assert.equal(safeNextPath("/dashboard?next=https%3A%2F%2Foutside.invalid"), "/dashboard?next=https%3A%2F%2Foutside.invalid");
    assert.equal(safeNextPath("//outside.invalid", "/login"), "/login");
  });
});

describe("kuota auth yang ditolak secara lokal", () => {
  it("percobaan login yang ditolak tidak menghabiskan kuota akun dari IP lain", async (t) => {
    useLocalLimits(t);
    let allowed = 0;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (await checkAuthRateLimits("login", "member@example.invalid", "first-ip")) allowed += 1;
    }
    assert.equal(allowed, 10);
    assert.equal(await checkAuthRateLimits("login", "member@example.invalid", "second-ip"), true);
  });

  it("tetap menerapkan batas global akun untuk percobaan dari beberapa IP", async (t) => {
    useLocalLimits(t);
    for (let index = 0; index < 30; index += 1) {
      assert.equal(await checkAuthRateLimits("login", "member@example.invalid", `ip-${Math.floor(index / 10)}`), true);
    }
    assert.equal(await checkAuthRateLimits("login", "member@example.invalid", "fourth-ip"), false);
  });

  for (const kind of ["register", "reset"] as const) {
    it(`${kind} memeriksa IP sebelum memakai kuota identitas baru`, async (t) => {
      useLocalLimits(t);
      for (let index = 0; index < 10; index += 1) {
        assert.equal(await checkAuthRateLimits(kind, `used${index}@example.invalid`, "first-ip"), true);
      }
      for (let attempt = 0; attempt < 8; attempt += 1) {
        assert.equal(await checkAuthRateLimits(kind, "member@example.invalid", "first-ip"), false);
      }
      assert.equal(await checkAuthRateLimits(kind, "member@example.invalid", "second-ip"), true);
    });
  }
});

describe("scope path media privat", () => {
  it("menerima path unggahan dan duplikasi yang kanonis", () => {
    for (const path of [
      `${invitationId}/gallery/${objectId}.jpg`,
      `${invitationId}/couple/${objectId}.png`,
      `${invitationId}/story/${objectId}.webp`,
      `${invitationId}/${objectId}.jpg`,
      `${invitationId}/music/${objectId}-nama_lagu.mp3`,
    ]) assert.equal(isInvitationMediaPath(path, invitationId), true, path);
    assert.equal(isInvitationMusicPath(`${invitationId}/music/${objectId}.ogg`, invitationId), true);
    assert.equal(isInvitationMusicPath(`${invitationId}/gallery/${objectId}.jpg`, invitationId), false);
  });

  it("menolak folder asing, path ambigu, encoding, dan karakter kontrol", () => {
    for (const path of [
      null, `${foreignId}/gallery/foto.jpg`, `${invitationId}/../foto.jpg`,
      `${invitationId}/gallery/./foto.jpg`, `${invitationId}//foto.jpg`,
      `${invitationId}/gallery/%2e%2e/foto.jpg`, `${invitationId}/gallery/foto.jpg?x=1`,
      `${invitationId}/gallery/foto.jpg\n`, `${invitationId}/gallery\\foto.jpg`,
      `${invitationId}/gallery/..`, `${invitationId}/`,
    ]) assert.equal(isInvitationMediaPath(path, invitationId), false, String(path));
  });

  it("loader hanya menandatangani aset undangan yang dimuat", async (t) => {
    const originalEnv = process.env;
    process.env = { ...originalEnv, NEXT_PUBLIC_SUPABASE_URL: "https://media.invalid", SUPABASE_SERVICE_ROLE_KEY: "local-test-only" };
    t.after(() => { process.env = originalEnv; });
    const ownPhoto = `${invitationId}/gallery/${objectId}.webp`;
    const ownMusic = `${invitationId}/music/${objectId}.mp3`;
    const ownQris = `${invitationId}/qris/${objectId}.png`;
    const signedRequests: string[][] = [];
    let validMusic = false;
    t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const request = new Request(input, init);
      if (request.url.startsWith("https://media.invalid/rest/v1/invitations?")) {
        return Response.json({
          id: invitationId, slug: "scope-test", groom_nickname: "Satu", bride_nickname: "Dua", cover_photo_path: null,
          invitation_settings: { music_enabled: true, music_track_path: validMusic ? ownMusic : `${foreignId}/music/lagu.mp3` },
          events: [], wishes: [],
          gifts: [{ id: "qris", qris_path: ownQris, sort_order: 0 }],
          media: [ownPhoto, `${foreignId}/gallery/foto.jpg`, `${invitationId}/gallery/../foto.jpg`].map((storage_path, index) => ({
            id: `photo-${index}`, storage_path, kind: "gallery", sort_order: index, caption: null, width: 800, height: 600,
          })),
        });
      }
      assert.equal(request.url, "https://media.invalid/storage/v1/object/sign/invitation-media");
      const body = await request.json() as { paths: string[] };
      signedRequests.push(body.paths);
      return Response.json(body.paths.map((path) => ({ path, signedURL: `/object/sign/invitation-media/${path}?token=local` })));
    });
    const invalid = await loadInvitation("scope-invalid-music");
    assert.deepEqual(signedRequests[0], [ownPhoto, ownQris]);
    assert.deepEqual(invalid?.media.map((item) => item.storagePath), [ownPhoto]);
    assert.equal(invalid?.settings.musicUrl, null);
    validMusic = true;
    const valid = await loadInvitation("scope-valid-music");
    assert.deepEqual(signedRequests[1], [ownPhoto, ownMusic, ownQris]);
    assert.match(valid?.settings.musicUrl ?? "", /token=local/);
  });

  it("constraint menolak referensi baru yang asing tanpa menghapus data lama", async () => {
    const db = new PGlite();
    const migrate = (name: string) => db.exec(readFileSync(resolve(`prisma/migrations/${name}/migration.sql`), "utf8"));
    try {
      await db.exec(`
        create schema auth;
        create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
        create function auth.uid() returns uuid language sql stable as $$
          select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
        $$;
        create role authenticated nologin;
        create role anon nologin;
        create role service_role nologin bypassrls;
      `);
      await migrate("20261027000000_init");
      await db.query("insert into auth.users(id) values ($1)", [ownerId]);
      await db.query("insert into invitations(id,owner_id,slug,groom_nickname,bride_nickname) values ($1,$2,'scope-db','Satu','Dua')", [invitationId, ownerId]);
      const oldPath = `${foreignId}/gallery/old.jpg`;
      await db.query("insert into media(invitation_id,storage_path) values ($1,$2)", [invitationId, oldPath]);
      await migrate("20270101000000_media_path_scope");
      const old = await db.query<{ storage_path: string }>("select storage_path from media");
      assert.equal(old.rows[0].storage_path, oldPath);
      await db.exec("grant usage on schema public, auth to authenticated; grant select, insert, update, delete on all tables in schema public to authenticated;");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ownerId]);
      await db.exec("set role authenticated");
      for (const path of [oldPath, `${invitationId}/../gallery/foto.jpg`, `${invitationId}/gallery/%2e/foto.jpg`, `${invitationId}/gallery/foto.jpg\n`]) {
        await assert.rejects(() => db.query("insert into media(invitation_id,storage_path) values ($1,$2)", [invitationId, path]), /media_storage_path_scope/);
      }
      for (const path of [`${invitationId}/gallery/${objectId}.jpg`, `${invitationId}/${objectId}.webp`]) {
        await db.query("insert into media(invitation_id,storage_path) values ($1,$2)", [invitationId, path]);
      }
      await assert.rejects(() => db.query("update invitation_settings set music_track_path=$2 where invitation_id=$1", [invitationId, `${foreignId}/music/lagu.mp3`]), /invitation_settings_music_path_scope/);
      await assert.rejects(() => db.query("update invitation_settings set music_track_path=$2 where invitation_id=$1", [invitationId, `${invitationId}/music/..`]), /invitation_settings_music_path_scope/);
      await db.query("update invitation_settings set music_track_path=$2 where invitation_id=$1", [invitationId, `${invitationId}/music/${objectId}-lagu.mp3`]);
      await db.query("update invitation_settings set music_track_path=null where invitation_id=$1", [invitationId]);
    } finally {
      await db.close();
    }
  });
});
