import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const owner = "11111111-1111-4111-8111-111111111111";
const invitation = "22222222-2222-4222-8222-222222222222";
const guest = "33333333-3333-4333-8333-333333333333";
const akad = "44444444-4444-4444-8444-444444444444";
const reception = "55555555-5555-4555-8555-555555555555";
const foreignEvent = "66666666-6666-4666-8666-666666666666";
const otherInvitation = "77777777-7777-4777-8777-777777777777";
const editor = "88888888-8888-4888-8888-888888888888";
const viewer = "99999999-9999-4999-8999-999999999999";
const outsider = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const consistencyMigration = "20270101010000_guest_state_consistency";

async function migrate(db: PGlite, name: string) {
  await db.exec(readFileSync(resolve("prisma/migrations", name, "migration.sql"), "utf8"));
}

async function setup(db: PGlite, latest = true) {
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
  await migrate(db, "20261027000000_init");
  await db.exec(`
    grant usage on schema public, auth to authenticated, anon, service_role;
    grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
  `);
  await migrate(db, "20261229000000_save_rsvp");
  if (latest) await migrate(db, consistencyMigration);
  await db.query("insert into auth.users(id) values ($1), ($2), ($3), ($4)", [owner, editor, viewer, outsider]);
}

async function seed(db: PGlite) {
  await db.exec("reset role; truncate invitations cascade");
  await db.query(`insert into invitations(id, owner_id, slug, groom_nickname, bride_nickname, status)
    values ($1, $3, 'satu', 'Adi', 'Dina', 'active'),
           ($2, $4, 'dua', 'Rio', 'Nisa', 'active')`, [invitation, otherInvitation, owner, outsider]);
  await db.query(`insert into invitation_members(invitation_id, user_id, role)
    values ($1, $2, 'editor'), ($1, $3, 'viewer')`, [invitation, editor, viewer]);
  await db.query(`insert into events(id, invitation_id, title, starts_at)
    values ($1, $4, 'Akad', now()), ($2, $4, 'Resepsi', now()),
           ($3, $5, 'Acara lain', now())`, [akad, reception, foreignEvent, invitation, otherInvitation]);
  await db.query(`insert into guests(id, invitation_id, slug, name, seats)
    values ($1, $2, 'ani', 'Ani', 2)`, [guest, invitation]);
}

async function role(db: PGlite, which: "authenticated" | "service_role" | "anon", uid = "") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
  await db.exec("set role " + which);
}

async function save(db: PGlite, eventIds = [akad, reception]) {
  await role(db, "service_role");
  try {
    const result = await db.query<{ result: string }>(`select public.save_rsvp(
      'satu', 'ani', $1::jsonb, null, false, null) as result`, [JSON.stringify(eventIds.map((eventId) => ({
      eventId, attendance: "hadir", paxCount: 2,
    })))]);
    return result.rows[0].result;
  } finally {
    await db.exec("reset role");
  }
}

async function update(db: PGlite, eventIds: (string | null)[], options: {
  name?: string; seats?: number; invitationId?: string; guestId?: string;
} = {}) {
  return (await db.query<{ result: string }>(`select public.update_guest(
    $1, $2, $3, 'ibu', null, 'teman', $4, $5::uuid[]) as result`, [
    options.invitationId ?? invitation, options.guestId ?? guest,
    options.name ?? "Ani baru", options.seats ?? 2, eventIds,
  ])).rows[0].result;
}

async function eventAnswers(db: PGlite) {
  return (await db.query<{ event_id: string }>("select event_id from rsvp where guest_id = $1 order by event_id", [guest]))
    .rows.map((row) => row.event_id);
}

async function delivery(db: PGlite, id = guest) {
  return (await db.query<{ delivery: string; sent: number | null; opened: number | null }>(`
    select delivery, extract(epoch from sent_at)::float8 as sent,
      extract(epoch from first_opened_at)::float8 as opened from guests where id = $1`, [id])).rows[0];
}

describe("konsistensi assignment dan RSVP", () => {
  let db: PGlite;
  before(async () => { db = new PGlite(); await setup(db); });
  beforeEach(() => seed(db));
  after(() => db.close());

  it("pemilik mengubah detail dan mencabut RSVP acara lama dalam satu transaksi", async () => {
    assert.equal(await save(db), "ok");
    await role(db, "authenticated", owner);
    assert.equal(await update(db, [reception]), "ok");
    assert.deepEqual(await eventAnswers(db), [reception]);
    const details = (await db.query("select name, title, category, slug from guests where id = $1", [guest])).rows;
    assert.deepEqual(details, [{ name: "Ani baru", title: "ibu", category: "teman", slug: "ani" }]);
    assert.equal(await save(db, [akad]), "event");
    assert.equal(await save(db, [reception]), "ok");
  });

  it("editor dapat memperbarui tamu dan assignment kosong tetap berarti semua acara", async () => {
    assert.equal(await save(db), "ok");
    await role(db, "authenticated", editor);
    assert.equal(await update(db, [akad, reception]), "ok");
    assert.equal(await update(db, []), "ok");
    assert.deepEqual(await eventAnswers(db), [akad, reception]);
    assert.equal((await db.query("select * from guest_events where guest_id=$1", [guest])).rows.length, 0);
    assert.equal(await save(db), "ok");
  });

  it("menilai assignment akhir transaksi tanpa menghapus jawaban pada subset sementara", async () => {
    assert.equal(await save(db), "ok");
    await role(db, "authenticated", owner);
    await db.exec("begin");
    await db.query("insert into guest_events values ($1, $2)", [guest, akad]);
    assert.deepEqual(await eventAnswers(db), [akad, reception]);
    await db.query("insert into guest_events values ($1, $2)", [guest, reception]);
    await db.exec("commit");
    assert.deepEqual(await eventAnswers(db), [akad, reception]);
    await db.exec("begin");
    await db.query("delete from guest_events where guest_id=$1 and event_id=$2", [guest, akad]);
    await db.query("delete from guest_events where guest_id=$1 and event_id=$2", [guest, reception]);
    await db.exec("commit");
    assert.deepEqual(await eventAnswers(db), [akad, reception]);
  });

  it("penghapusan assignment langsung juga membersihkan jawaban yang dicabut", async () => {
    assert.equal(await save(db), "ok");
    await role(db, "authenticated", owner);
    await db.query("insert into guest_events values ($1, $2), ($1, $3)", [guest, akad, reception]);
    await db.query("delete from guest_events where guest_id=$1 and event_id=$2", [guest, akad]);
    assert.deepEqual(await eventAnswers(db), [reception]);
  });

  it("perubahan assignment yang dibatalkan tidak mengubah RSVP maupun detail", async () => {
    assert.equal(await save(db), "ok");
    await role(db, "authenticated", owner);
    await db.exec("begin");
    assert.equal(await update(db, [reception]), "ok");
    await db.exec("rollback");
    assert.deepEqual(await eventAnswers(db), [akad, reception]);
    assert.deepEqual((await db.query("select name from guests where id=$1", [guest])).rows, [{ name: "Ani" }]);
    assert.equal((await db.query("select * from guest_events where guest_id=$1", [guest])).rows.length, 0);
  });

  it("validasi acara dan detail menolak seluruh perubahan tanpa data parsial", async () => {
    assert.equal(await save(db), "ok");
    await role(db, "authenticated", owner);
    for (const eventIds of [[foreignEvent], [akad, akad], [null]]) {
      assert.equal(await update(db, eventIds), "event");
    }
    assert.equal(await update(db, [akad], { name: " " }), "invalid");
    assert.equal(await update(db, [akad], { seats: 0 }), "invalid");
    assert.deepEqual(await eventAnswers(db), [akad, reception]);
    assert.deepEqual((await db.query("select name from guests where id=$1", [guest])).rows, [{ name: "Ani" }]);
  });

  it("menolak viewer, pengguna lain, anon, serta id tamu lintas undangan", async () => {
    for (const uid of [viewer, outsider]) {
      await role(db, "authenticated", uid);
      assert.equal(await update(db, [akad]), "forbidden");
    }
    await role(db, "authenticated", owner);
    assert.equal(await update(db, [akad], { guestId: outsider }), "not_found");
    assert.equal(await update(db, [foreignEvent], { invitationId: otherInvitation }), "forbidden");
    await role(db, "anon");
    await assert.rejects(() => update(db, []), /permission denied for function update_guest/i);
    await db.exec("reset role");
    assert.deepEqual((await db.query("select name from guests where id=$1", [guest])).rows, [{ name: "Ani" }]);
  });

  it("menolak perubahan tamu dan undangan yang sudah dihapus", async () => {
    await db.query("update guests set deleted_at=now() where id=$1", [guest]);
    await role(db, "authenticated", owner);
    assert.equal(await update(db, []), "not_found");
    await db.exec("reset role");
    await db.query("update guests set deleted_at=null where id=$1", [guest]);
    await db.query("update invitations set deleted_at=now() where id=$1", [invitation]);
    await role(db, "authenticated", owner);
    assert.equal(await update(db, []), "not_found");
  });
});

describe("status dan waktu pengiriman atomik", () => {
  let db: PGlite;
  const sentAt = "2027-01-01T01:00:00Z";
  const openedAt = "2027-01-01T02:00:00Z";
  const later = "2027-01-01T03:00:00Z";
  const epoch = (value: string) => Date.parse(value) / 1000;
  before(async () => { db = new PGlite(); await setup(db); });
  beforeEach(() => seed(db));
  after(() => db.close());

  it("mark lalu open mempertahankan waktu kirim pertama saat tracking dan penandaan diulang", async () => {
    await role(db, "authenticated", owner);
    await db.query("update guests set delivery='terkirim', sent_at=$2 where id=$1", [guest, sentAt]);
    await role(db, "service_role");
    await db.query("update guests set delivery='dibuka', sent_at=$2, first_opened_at=$2 where id=$1", [guest, openedAt]);
    await role(db, "authenticated", owner);
    await db.query("update guests set delivery='terkirim', sent_at=$2 where id=$1", [guest, later]);
    assert.deepEqual(await delivery(db), { delivery: "dibuka", sent: epoch(sentAt), opened: epoch(openedAt) });
    await role(db, "service_role");
    await db.query("update guests set delivery='dibuka', sent_at=$2, first_opened_at=$2 where id=$1", [guest, later]);
    assert.deepEqual(await delivery(db), { delivery: "dibuka", sent: epoch(sentAt), opened: epoch(openedAt) });
  });

  it("open lalu mark tidak menurunkan status atau mengganti kedua waktu pertama", async () => {
    await role(db, "service_role");
    await db.query("update guests set delivery='dibuka', sent_at=$2, first_opened_at=$2 where id=$1", [guest, openedAt]);
    await role(db, "authenticated", owner);
    await db.query("update guests set delivery='terkirim', sent_at=$2 where id=$1", [guest, later]);
    await db.query("update guests set delivery='belum_dikirim', sent_at=null, first_opened_at=null where id=$1", [guest]);
    assert.deepEqual(await delivery(db), { delivery: "dibuka", sent: epoch(openedAt), opened: epoch(openedAt) });
  });

  it("penandaan massal mengisi waktu bersama status dan mempertahankan waktu lama", async () => {
    await db.query("update guests set sent_at=$2 where id=$1", [guest, sentAt]);
    await role(db, "authenticated", owner);
    await db.query("update guests set delivery='terkirim', sent_at=$2 where id=$1 and delivery='belum_dikirim'", [guest, later]);
    assert.deepEqual(await delivery(db), { delivery: "terkirim", sent: epoch(sentAt), opened: null });
    await db.query("update guests set delivery='belum_dikirim', name='Nama baru' where id=$1", [guest]);
    assert.deepEqual(await delivery(db), { delivery: "terkirim", sent: epoch(sentAt), opened: null });
  });
});

it("migrasi membersihkan RSVP lama hanya untuk assignment eksplisit yang sudah dicabut", async () => {
  const db = new PGlite();
  try {
    await setup(db, false);
    await seed(db);
    assert.equal(await save(db), "ok");
    await db.query("insert into guest_events values ($1, $2)", [guest, reception]);
    await migrate(db, consistencyMigration);
    assert.deepEqual(await eventAnswers(db), [reception]);
  } finally {
    await db.close();
  }
});
