import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { planInvitationAssetCopies } from "../lib/dashboard/duplication";
import { duplicateSlug, validateSlug } from "../lib/dashboard/slug";

const source = "11111111-1111-4111-8111-111111111111";
const target = "22222222-2222-4222-8222-222222222222";
const owner = "33333333-3333-4333-8333-333333333333";
const editor = "44444444-4444-4444-8444-444444444444";

it("duplikasi menerima UUID kapital dan mempertahankan key sumber yang sebenarnya", () => {
  const sourceId = "abcdefab-abcd-4abc-8abc-abcdefabcdef";
  const targetId = "fedcbafe-dcba-4fed-8fed-fedcbafedcba";
  const cover = `${sourceId.toUpperCase()}/cover.jpg`;
  const gallery = `${sourceId}/gallery/photo.jpg`;
  const copies = planInvitationAssetCopies({
    invitation: { cover_photo_path: cover }, settings: { music_track_path: null },
    media: [{ storage_path: gallery }], gifts: [],
  }, sourceId.toUpperCase(), targetId.toUpperCase());
  assert.equal(Object.keys(copies.covers)[0], cover);
  assert.ok(copies.covers[cover].startsWith(`${targetId}/`));
  assert.ok(copies["invitation-media"][gallery].startsWith(`${targetId}/gallery/`));
  assert.throws(() => planInvitationAssetCopies({
    invitation: { cover_photo_path: `${targetId}/cover.jpg` }, settings: { music_track_path: null }, media: [], gifts: [],
  }, sourceId.toUpperCase(), targetId.toUpperCase()), /tidak valid/);
});

it("menyalin aset mandiri termasuk QRIS, serta menolak referensi undangan lain", () => {
  const sharedPath = `${source}/gallery/photo.jpg`;
  const qris = `${source}/qris/55555555-5555-4555-8555-555555555555.png`;
  const snapshot = {
    invitation: { cover_photo_path: `${source}/cover.jpg` },
    settings: { music_track_path: `${source}/music/song.mp3` },
    media: [{ storage_path: sharedPath }, { storage_path: sharedPath }],
    gifts: [{ qris_path: qris }, { qris_path: null }],
  };
  const copies = planInvitationAssetCopies(snapshot, source, target);
  assert.equal(Object.keys(copies["invitation-media"]).length, 3);
  assert.match(copies.covers[`${source}/cover.jpg`], new RegExp(`^${target}/[0-9a-f-]+\\.jpg$`));
  assert.match(copies["invitation-media"][qris], new RegExp(`^${target}/qris/[0-9a-f-]+\\.png$`));
  assert.match(copies["invitation-media"][`${source}/music/song.mp3`], new RegExp(`^${target}/music/[0-9a-f-]+\\.mp3$`));
  assert.throws(() => planInvitationAssetCopies({ ...snapshot, media: [{ storage_path: `${target}/gallery/foreign.jpg` }] }, source, target));
  assert.throws(() => planInvitationAssetCopies({ ...snapshot, media: [{ storage_path: `${source}/../foreign.jpg` }] }, source, target));
  for (const attempt of [1, 2, 19]) {
    const slug = duplicateSlug("A".repeat(60), attempt);
    assert.equal(validateSlug(slug), null);
    assert.ok(slug.length <= 60);
  }
  assert.notEqual(duplicateSlug("pasangan", 1), duplicateSlug("pasangan", 2));
});

it("duplikasi atomik memisahkan data tamu, menolak editor, dan rollback saat aset atau snapshot berubah", async () => {
  const db = new PGlite();
  const migrate = async (name: string) => db.exec(readFileSync(resolve(`prisma/migrations/${name}/migration.sql`), "utf8"));
  const asUser = async (id: string | null) => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? ""]);
    await db.exec(id ? "set role authenticated" : "set role service_role");
  };
  const getSnapshot = async (actor = owner) => (await db.query<{ snapshot: unknown }>(
    "select public.invitation_duplication_snapshot($1, $2) as snapshot", [source, actor],
  )).rows[0].snapshot;
  const duplicate = async (id: string, slug: string, snapshot: unknown, assets: unknown, actor = owner) => db.query(
    "select public.duplicate_invitation($1,$2,$3,$4,$5,$6)", [source, actor, id, slug, snapshot, assets],
  );
  try {
    await db.exec(`
      create schema auth;
      create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      create role authenticated nologin;
      create role anon nologin;
      create role service_role nologin bypassrls;
    `);
    await migrate("20261027000000_init");
    await migrate("20261210090000_team_invites");
    await migrate("20261210090100_whatsapp_templates");
    await migrate("20261211000000_gift_qris");
    await migrate("20261211001000_gift_qris_scope");
    await migrate("20261211010000_invitation_lifecycle");
    await migrate("20261225000000_paket_lengkap_activation");
    await migrate("20270101000000_media_path_scope");
    await migrate("20270101010000_guest_state_consistency");
    await db.exec(`
      grant usage on schema public, auth to authenticated, service_role;
      grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
      grant usage, select on all sequences in schema public to authenticated, service_role;
    `);
    await db.query("insert into auth.users(id) values ($1),($2)", [owner, editor]);
    await db.query(`insert into invitations(id,owner_id,slug,groom_nickname,bride_nickname,status,cover_photo_path,published_at,activated_at)
      values ($1,$2,'pasangan','Satu','Dua','active',$3,now(),now())`, [source, owner, `${source}/cover.jpg`]);
    await db.query("insert into invitation_members(invitation_id,user_id,role) values ($1,$2,'editor')", [source, editor]);
    await db.query(`update invitation_settings set theme_key='custom-theme', design_tokens='{"accent":"red"}',
      whatsapp_templates='{"preset":"santai-teman"}', music_enabled=true,music_track_path=$2 where invitation_id=$1`, [source, `${source}/music/song.mp3`]);
    const eventId = "55555555-5555-4555-8555-555555555555";
    const guestId = "66666666-6666-4666-8666-666666666666";
    await db.query("insert into events(id,invitation_id,title,starts_at) values ($1,$2,'Akad',now())", [eventId, source]);
    await db.query("insert into media(invitation_id,storage_path,caption) values ($1,$2,'Foto kenangan')", [source, `${source}/gallery/photo.jpg`]);
    await db.query("insert into gifts(invitation_id,provider,qris_path) values ($1,'QRIS',$2)", [source, `${source}/qris/77777777-7777-4777-8777-777777777777.png`]);
    await db.query("insert into guests(id,invitation_id,name,slug) values ($1,$2,'Tamu','tamu')", [guestId, source]);
    await db.query("insert into guest_events values ($1,$2)", [guestId, eventId]);
    await db.query("insert into rsvp(guest_id,event_id,attendance) values ($1,$2,'hadir')", [guestId, eventId]);
    await db.query("insert into wishes(invitation_id,name,message) values ($1,'Tamu','Selamat')", [source]);
    await db.query("insert into invitation_views(invitation_id) values ($1)", [source]);
    await db.query("insert into invitation_invites(invitation_id,email) values ($1,'team@example.test')", [source]);
    await asUser(editor);
    await assert.rejects(() => db.query("update invitations set status='archived' where id=$1", [source]), /pemilik/i);
    await assert.rejects(() => db.query("update invitations set published_at=null where id=$1", [source]), /pemilik/i);
    await assert.rejects(() => getSnapshot(), /permission denied/i);
    await asUser(null);
    await assert.rejects(() => getSnapshot(editor), /izin ditolak/i);
    const snapshot = await getSnapshot() as Parameters<typeof planInvitationAssetCopies>[0];
    const assets = planInvitationAssetCopies(snapshot, source, target);
    // Hilangnya QRIS menggagalkan transaksi sesudah row invitation dan acara disisipkan.
    const brokenAssets = structuredClone(assets);
    delete brokenAssets["invitation-media"][`${source}/qris/77777777-7777-4777-8777-777777777777.png`];
    await assert.rejects(() => duplicate(target, "pasangan-copy", snapshot, brokenAssets), /asset/i);
    assert.equal((await db.query("select id from invitations where id=$1", [target])).rows.length, 0);
    assert.equal((await db.query("select id from events where invitation_id=$1", [target])).rows.length, 0);
    await duplicate(target, "pasangan-copy", snapshot, assets);
    const copied = (await db.query<{ status: string; published_at: unknown; activated_at: unknown; cover_photo_path: string }>("select * from invitations where id=$1", [target])).rows[0];
    assert.equal(copied.status, "draft");
    assert.equal(copied.published_at, null);
    assert.equal(copied.activated_at, null);
    assert.equal(copied.cover_photo_path, assets.covers[`${source}/cover.jpg`]);
    const settings = (await db.query<{ theme_key: string; whatsapp_templates: unknown; music_track_path: string }>("select * from invitation_settings where invitation_id=$1", [target])).rows[0];
    assert.equal(settings.theme_key, "custom-theme");
    assert.deepEqual(settings.whatsapp_templates, { preset: "santai-teman" });
    assert.equal(settings.music_track_path, assets["invitation-media"][`${source}/music/song.mp3`]);
    assert.equal((await db.query<{ title: string }>("select title from events where invitation_id=$1", [target])).rows[0].title, "Akad");
    assert.equal((await db.query<{ storage_path: string }>("select storage_path from media where invitation_id=$1", [target])).rows[0].storage_path, assets["invitation-media"][`${source}/gallery/photo.jpg`]);
    assert.equal((await db.query<{ qris_path: string }>("select qris_path from gifts where invitation_id=$1", [target])).rows[0].qris_path, assets["invitation-media"][`${source}/qris/77777777-7777-4777-8777-777777777777.png`]);
    assert.deepEqual((await db.query("select user_id,role from invitation_members where invitation_id=$1", [target])).rows, [{ user_id: owner, role: "owner" }]);
    for (const table of ["guests", "wishes", "invitation_views", "invitation_invites"]) {
      assert.equal((await db.query(`select * from ${table} where invitation_id=$1`, [target])).rows.length, 0);
    }
    assert.equal((await db.query("select r.* from rsvp r join events e on e.id=r.event_id where e.invitation_id=$1", [target])).rows.length, 0);
    assert.equal((await db.query("select g.* from guest_events g join events e on e.id=g.event_id where e.invitation_id=$1", [target])).rows.length, 0);
    const secondId = "88888888-8888-4888-8888-888888888888";
    await assert.rejects(() => duplicate(secondId, "pasangan-copy", snapshot, planInvitationAssetCopies(snapshot, source, secondId)), /unique/i);
    assert.equal((await db.query("select id from invitations where id=$1", [secondId])).rows.length, 0);
    await db.query("update events set title='Akad berubah' where invitation_id=$1", [source]);
    await assert.rejects(() => duplicate(secondId, "pasangan-copy-2", snapshot, planInvitationAssetCopies(snapshot, source, secondId)), /berubah/i);
    await asUser(owner);
    await db.query("update invitations set status='archived',published_at=null where id=$1", [source]);
    assert.equal((await db.query("select id from invitations where id=$1 and status='active'", [source])).rows.length, 0);
    await assert.rejects(() => db.query("update invitations set status='active' where id=$1", [source]), /draf/i);
    await db.query("update invitations set status='draft' where id=$1", [source]);
    assert.equal((await db.query<{ status: string }>("select status from invitations where id=$1", [source])).rows[0].status, "draft");
    await asUser(null);
    await db.query("update invitations set deleted_at=now() where id=$1", [source]);
    await assert.rejects(() => getSnapshot(), /izin ditolak/i);
  } finally {
    await db.close();
  }
});
