import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const owner = "11111111-1111-4111-8111-111111111111";
const invitation = "22222222-2222-4222-8222-222222222222";

it("gate Paket Lengkap: pemilik tidak bisa aktivasi atau publikasi sendiri", async () => {
  const db = new PGlite();
  const migrate = async (name: string) =>
    db.exec(readFileSync(resolve(`prisma/migrations/${name}/migration.sql`), "utf8"));
  const asUser = async (id: string | null) => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? ""]);
    await db.exec(id ? "set role authenticated" : "set role service_role");
  };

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
    await migrate("20261211010000_invitation_lifecycle");
    await migrate("20261225000000_paket_lengkap_activation");
    await db.exec(`
      grant usage on schema public, auth to authenticated, service_role;
      grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
      grant usage, select on all sequences in schema public to authenticated, service_role;
    `);
    await db.query("insert into auth.users(id) values ($1)", [owner]);

    await asUser(owner);
    await assert.rejects(
      () =>
        db.query(
          `insert into invitations(id,owner_id,slug,groom_nickname,bride_nickname,status)
           values ($1,$2,'aktif','Satu','Dua','active')`,
          [invitation, owner],
        ),
      /draf/i,
    );
    await assert.rejects(
      () =>
        db.query(
          `insert into invitations(id,owner_id,slug,groom_nickname,bride_nickname,activated_at)
           values ($1,$2,'bayar','Satu','Dua',now())`,
          [invitation, owner],
        ),
      /Paket Lengkap/i,
    );

    await db.query(
      `insert into invitations(id,owner_id,slug,groom_nickname,bride_nickname)
       values ($1,$2,'draf','Satu','Dua')`,
      [invitation, owner],
    );
    assert.equal(
      (
        await db.query<{ activated_at: unknown }>(
          "select activated_at from invitations where id=$1",
          [invitation],
        )
      ).rows[0].activated_at,
      null,
    );

    await assert.rejects(
      () => db.query("update invitations set activated_at=now() where id=$1", [invitation]),
      /Paket Lengkap/i,
    );
    await assert.rejects(
      () => db.query("update invitations set status='active' where id=$1", [invitation]),
      /Paket Lengkap/i,
    );

    await asUser(null);
    await assert.rejects(
      () => db.query("update invitations set status='active' where id=$1", [invitation]),
      /invitations_active_requires_package|check constraint/i,
    );

    await db.query("update invitations set activated_at=now() where id=$1", [invitation]);
    await asUser(owner);
    await assert.rejects(
      () => db.query("update invitations set activated_at=null where id=$1", [invitation]),
      /Paket Lengkap/i,
    );
    await db.query("update invitations set status='active' where id=$1", [invitation]);
    assert.equal(
      (
        await db.query<{ status: string }>("select status from invitations where id=$1", [invitation])
      ).rows[0].status,
      "active",
    );

    await asUser(null);
    await assert.rejects(
      () => db.query("update invitations set activated_at=null where id=$1", [invitation]),
      /invitations_active_requires_package|check constraint/i,
    );
    await db.query(
      "update invitations set status='draft', published_at=null, activated_at=null where id=$1",
      [invitation],
    );
    await asUser(owner);
    await assert.rejects(
      () => db.query("update invitations set status='active' where id=$1", [invitation]),
      /Paket Lengkap/i,
    );
  } finally {
    await db.close();
  }
});
