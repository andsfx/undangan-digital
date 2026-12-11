import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

it("menerapkan batas peran, email, dan klaim token tim satu kali", async () => {
  const db = new PGlite();
  const owner = "11111111-1111-4111-8111-111111111111";
  const guest = "22222222-2222-4222-8222-222222222222";
  const other = "33333333-3333-4333-8333-333333333333";
  const invitation = "44444444-4444-4444-8444-444444444444";
  const token = "55555555-5555-4555-8555-555555555555";
  const expired = "66666666-6666-4666-8666-666666666666";
  const replay = "77777777-7777-4777-8777-777777777777";
  const migrate = async (name: string) => db.exec(readFileSync(resolve(`prisma/migrations/${name}/migration.sql`), "utf8"));
  const asUser = async (uid: string | null) => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);
    await db.exec(uid ? "set role authenticated" : "set role service_role");
  };
  const claim = async (whichToken: string, id = guest, email = "guest@example.test") =>
    (await db.query<{ claimed: boolean }>("select * from public.accept_invitation_invite($1, $2, $3)", [whichToken, id, email])).rows;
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
    await db.exec(`
      grant usage on schema public, auth to authenticated, anon, service_role;
      alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
      grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
      grant usage, select on all sequences in schema public to authenticated, service_role;
    `);
    await migrate("20261210090000_team_invites");
    await migrate("20261210090001_accept_invite_function");
    await migrate("20261210090100_whatsapp_templates");
    await db.query("insert into auth.users (id) values ($1), ($2), ($3)", [owner, guest, other]);
    await db.query("insert into invitations (id, owner_id, slug, groom_nickname, bride_nickname) values ($1, $2, 'edge-team', 'Satu', 'Dua')", [invitation, owner]);
    await asUser(owner);
    await db.query("insert into invitation_invites (invitation_id, email, role, token) values ($1, 'guest@example.test', 'editor', $2)", [invitation, token]);
    await assert.rejects(() => claim(token), /permission denied/i);
    await asUser(other);
    assert.equal((await db.query("select * from invitation_invites")).rows.length, 0);
    await assert.rejects(() => db.query("insert into invitation_invites (invitation_id, email) values ($1, 'other@example.test')", [invitation]), /row-level security/i);
    await asUser(null);
    assert.deepEqual(await claim(token, guest, "wrong@example.test"), []);
    assert.equal((await claim(token))[0]?.claimed, true);
    assert.equal((await claim(token))[0]?.claimed, false);
    assert.equal((await db.query("select * from invitation_members where invitation_id=$1 and user_id=$2", [invitation, guest])).rows.length, 1);
    await db.query("insert into invitation_invites (invitation_id, email, token, expires_at) values ($1, 'other@example.test', $2, now())", [invitation, expired]);
    assert.equal((await claim(expired, other, "other@example.test"))[0]?.claimed, false);
    assert.equal((await db.query("select * from invitation_members where invitation_id=$1 and user_id=$2", [invitation, other])).rows.length, 0);
    await db.query("insert into invitation_invites (invitation_id, email, token, role) values ($1, 'owner@example.test', $2, 'viewer')", [invitation, replay]);
    assert.equal((await claim(replay, owner, "owner@example.test"))[0]?.claimed, true);
    assert.equal((await db.query<{ role: string }>("select role from invitation_members where invitation_id=$1 and user_id=$2", [invitation, owner])).rows[0].role, "owner");
    await asUser(guest);
    const settings = { preset: "santai-teman", bodies: { "santai-teman": "Hai {nama}, {link}" } };
    await db.query("update invitation_settings set whatsapp_templates=$2 where invitation_id=$1", [invitation, JSON.stringify(settings)]);
    assert.deepEqual((await db.query<{ whatsapp_templates: unknown }>("select whatsapp_templates from invitation_settings where invitation_id=$1", [invitation])).rows[0].whatsapp_templates, settings);
    await asUser(null);
    await db.query("update invitation_members set role='viewer' where invitation_id=$1 and user_id=$2", [invitation, guest]);
    await asUser(guest);
    assert.equal((await db.query("update invitation_settings set whatsapp_templates='{}' where invitation_id=$1 returning invitation_id", [invitation])).rows.length, 0);
    assert.equal((await db.query("select whatsapp_templates from invitation_settings where invitation_id=$1", [invitation])).rows.length, 1);
    await asUser(null);
    await db.query("delete from invitation_invites where token=$1", [expired]);
    assert.deepEqual(await claim(expired, other, "other@example.test"), []);
    await db.query("delete from invitation_invites where token=$1", [token]);
    await db.query("insert into invitation_invites (invitation_id, email, token) values ($1, 'guest@example.test', $2)", [invitation, token]);
    await db.query("update invitations set deleted_at=now() where id=$1", [invitation]);
    assert.deepEqual(await claim(token), []);
  } finally {
    await db.close();
  }
});
