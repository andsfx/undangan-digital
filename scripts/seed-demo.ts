/**
 * Fixture demo halaman undangan (Fase 2). Idempoten: aman dijalankan berulang.
 *
 * Semua baris yang dibuat/diubah berprefix demo:
 *   auth.users + profiles : demo@undangan.local / id tetap
 *   invitations           : slug "demo-undangan"
 *   anak-anaknya          : hanya baris milik invitation demo
 *
 * Tidak membuat tabel/kolom baru. Hapus fixture kapan saja:
 *   delete from public.invitations where slug = 'demo-undangan';
 *   delete from auth.users where email = 'demo@undangan.local';
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import "dotenv/config";
import { Client } from "pg";

const DEMO_USER_ID = "d0000000-0000-4000-8000-000000000001";
const DEMO_EMAIL = "demo@undangan.local";
const DEMO_SLUG = "demo-undangan";

const MEDIA_BUCKET = "invitation-media";
const DEMO_MEDIA_DIR = path.join(process.cwd(), "prisma", "data", "demo-media");

interface DemoMediaSeed {
  kind: "couple" | "gallery" | "story";
  file: string;
  caption: string | null;
  width: number;
  height: number;
  sortOrder: number;
}

/**
 * Aset di `prisma/data/demo-media/` diunggah ke bucket bersama baris `media`-nya.
 * Dimensi harus sama dengan berkasnya supaya next/image menghitung rasio dengan benar.
 * Urutan baris `couple` menentukan peran: urutan pertama = mempelai pria,
 * kedua = mempelai wanita (`CoupleSection` memakai `coupleMedia[0]` dan `[1]`).
 * Kredit dan lisensi: `prisma/data/demo-media/CREDITS.md`.
 */
const DEMO_MEDIA: DemoMediaSeed[] = [
  { kind: "couple", file: "couple-01.jpg", caption: null, width: 900, height: 676, sortOrder: 0 },
  { kind: "couple", file: "couple-02.jpg", caption: null, width: 900, height: 676, sortOrder: 1 },
  { kind: "gallery", file: "gallery-01.jpg", caption: "Potret pasangan", width: 900, height: 1412, sortOrder: 10 },
  { kind: "gallery", file: "gallery-02.jpg", caption: "Kebun teh sore hari", width: 900, height: 1354, sortOrder: 20 },
  { kind: "gallery", file: "gallery-03.jpg", caption: "Buket pengantin", width: 900, height: 1348, sortOrder: 30 },
  {
    kind: "story",
    file: "gallery-01.jpg",
    caption:
      "2021 · Pertemuan Pertama — Segalanya bermula dari pertemuan tak terduga di ruang diskusi desain Jakarta Selatan. Percakapan pertama tentang arsitektur, kopi, dan rencana perjalanan menjadi tiket awal kisah kami.",
    width: 900,
    height: 1412,
    sortOrder: 40,
  },
  {
    kind: "story",
    file: "gallery-02.jpg",
    caption:
      "2023 · Menjalin Kasih — Melintasi dua tahun penuh cerita, kami menemukan ketenangan di ketinggian yang sama. Saling menguatkan dalam pekerjaan, tawa, dan impian membuat kami mantap berjalan seiring.",
    width: 900,
    height: 1354,
    sortOrder: 50,
  },
  {
    kind: "story",
    file: "gallery-03.jpg",
    caption:
      "2025 · Lamaran Keluarga — Dengan restu penuh kedua orang tua dan keluarga besar, niat tulus kami dikukuhkan dalam momen lamaran yang hangat menuju hari yang dinantikan.",
    width: 900,
    height: 1348,
    sortOrder: 60,
  },
  {
    kind: "story",
    file: "couple-01.jpg",
    caption:
      "2026 · Menuju Hari Bahagia — Sabtu, 12 Desember 2026 menjadi titik pendaratan paling indah dalam perjalanan kami untuk resmi memulai kehidupan baru bersama. Mohon doa restu dari Anda semua.",
    width: 900,
    height: 676,
    sortOrder: 70,
  },
];

/**
 * Password akun fixture. Hanya untuk demo/lokal: jangan dipakai di produksi.
 * Ditulis ke auth.users sebagai bcrypt supaya bisa dipakai signInWithPassword.
 */
const DEMO_PASSWORD = "DemoUndangan2027!";

const DESIGN_TOKENS = {
  colors: {
    bg: "#f3ede2",
    surface: "#fffcf6",
    text: "#1d2a2d",
    muted: "#7d827e",
    accent: "#1f5a60",
  },
  fonts: {
    display: "Cormorant Garamond",
    body: "Inter",
  },
  scale: {
    small: "0.875rem",
    body: "1rem",
    display: "clamp(2.75rem, 9vw, 4.75rem)",
  },
  radius: {
    sm: "6px",
    md: "14px",
    lg: "26px",
  },
  spacing: {
    section: "5.5rem",
    gap: "1.25rem",
  },
};

const SECTION_ORDER = [
  "cover",
  "quote",
  "couple",
  "countdown",
  "events",
  "location",
  "story",
  "gallery",
  "gift",
  "rsvp",
  "closing",
  "live_stream",
];

const SECTION_VISIBILITY = {
  story: true,
  live_stream: false,
};

interface GuestSeed {
  slug: string;
  name: string;
  title: "bapak" | "ibu" | "keluarga";
  category: "vip" | "teman" | "keluarga";
  seats: number;
  delivery: "belum_dikirim" | "terkirim";
  sentAt: string | null;
  events: ("akad" | "resepsi")[];
}

const GUESTS: GuestSeed[] = [
  {
    slug: "budi-santoso",
    name: "Budi Santoso",
    title: "bapak",
    category: "vip",
    seats: 2,
    delivery: "terkirim",
    sentAt: "2026-10-27T03:00:00.000Z",
    events: ["akad", "resepsi"],
  },
  {
    slug: "siti-aminah",
    name: "Siti Aminah",
    title: "ibu",
    category: "teman",
    seats: 2,
    delivery: "terkirim",
    sentAt: "2026-10-27T03:05:00.000Z",
    events: ["akad", "resepsi"],
  },
  {
    slug: "keluarga-wijaya",
    name: "Wijaya",
    title: "keluarga",
    category: "keluarga",
    seats: 4,
    delivery: "belum_dikirim",
    sentAt: null,
    events: ["resepsi"],
  },
];

const WISHES: { guestSlug: string | null; name: string; message: string; status: "approved" | "pending" }[] = [
  {
    guestSlug: "siti-aminah",
    name: "Ibu Siti Aminah",
    message: "Selamat menempuh hidup baru, semoga menjadi keluarga yang sakinah, mawaddah, warahmah.",
    status: "approved",
  },
  {
    guestSlug: "keluarga-wijaya",
    name: "Keluarga Wijaya",
    message: "Turut berbahagia. Semoga hari besar ini membawa keberkahan untuk kalian berdua.",
    status: "approved",
  },
  {
    guestSlug: null,
    name: "Rina",
    message: "Barakallahu lakuma wa baraka alaikuma wa jama'a bainakuma fii khair.",
    status: "pending",
  },
];

async function uploadDemoMedia(invitationId: string) {
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi untuk mengunggah media demo",
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  for (const file of new Set(DEMO_MEDIA.map((item) => item.file))) {
    const body = await readFile(path.join(DEMO_MEDIA_DIR, file));
    const { error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(`${invitationId}/${file}`, body, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (error) {
      throw new Error(`gagal mengunggah ${file}: ${error.message}`);
    }
  }
}

async function seed(client: Client): Promise<{ invitationId: string }> {
  await client.query("begin");

  // Baris auth.users harus lengkap seperti buatan GoTrue: instance_id, aud, role,
  // token kosong, dan encrypted_password. Tanpa itu Auth API menganggap user
  // tidak ada sehingga login demo selalu gagal.
  await client.query(
    `insert into auth.users
       (id, instance_id, aud, role, email, encrypted_password,
        confirmation_token, recovery_token, email_change, email_change_token_new,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values
       ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2,
        extensions.crypt($3, extensions.gen_salt('bf')),
        '', '', '', '',
        now(), '{"provider":"email","providers":["email"]}'::jsonb, $4::jsonb, now(), now())
     on conflict (id) do update
       set email = excluded.email,
           raw_user_meta_data = excluded.raw_user_meta_data`,
    [DEMO_USER_ID, DEMO_EMAIL, DEMO_PASSWORD, JSON.stringify({ full_name: "Demo Undangan" })],
  );

  // Identitas provider email dipakai GoTrue untuk menautkan login password.
  // Kolom `email` generated dari identity_data, jadi tidak diisi langsung.
  await client.query(
    `insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
     values (
       $1::text,
       $1::uuid,
       jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true),
       'email',
       now(),
       now()
     )
     on conflict (provider_id, provider) do nothing`,
    [DEMO_USER_ID, DEMO_EMAIL],
  );

  // Trigger handle_new_user membuat profiles; baris ini menjaga fixture tetap
  // konsisten bila user sudah ada sebelum trigger dipasang.
  await client.query(
    `insert into public.profiles (id, full_name)
     values ($1, $2)
     on conflict (id) do update set full_name = excluded.full_name`,
    [DEMO_USER_ID, "Demo Undangan"],
  );

  const invitation = await client.query<{ id: string }>(
    `insert into public.invitations
       (owner_id, slug, status, groom_nickname, groom_full_name, groom_parents,
        bride_nickname, bride_full_name, bride_parents, quote_text, quote_source,
        cover_photo_path, published_at, activated_at)
     values
       ($1, $2, 'active', $3, $4, $5, $6, $7, $8, $9, $10, null, $11, now())
     on conflict (slug) do update set
       owner_id = excluded.owner_id,
       status = 'active',
       groom_nickname = excluded.groom_nickname,
       groom_full_name = excluded.groom_full_name,
       groom_parents = excluded.groom_parents,
       bride_nickname = excluded.bride_nickname,
       bride_full_name = excluded.bride_full_name,
       bride_parents = excluded.bride_parents,
       quote_text = excluded.quote_text,
       quote_source = excluded.quote_source,
       cover_photo_path = null,
       published_at = coalesce(public.invitations.published_at, excluded.published_at),
       activated_at = coalesce(public.invitations.activated_at, excluded.activated_at),
       deleted_at = null
     returning id`,
    [
      DEMO_USER_ID,
      DEMO_SLUG,
      "Rangga",
      "Rangga Pratama",
      "Bapak H. Sutrisno & Ibu Hj. Ratna",
      "Ayu",
      "Ayu Lestari",
      "Bapak I Made Wirawan & Ibu Ni Luh Sari",
      "Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan untukmu pasangan hidup dari jenismu sendiri, supaya kamu dapat ketenangan hati.",
      "QS. Ar-Rum: 21",
      "2026-10-20T02:00:00.000Z",
    ],
  );

  const invitationId = invitation.rows[0].id;

  await client.query(
    `insert into public.invitation_settings
       (invitation_id, theme_key, design_tokens, section_order, section_visibility,
        dress_code_enabled, dress_code_text, dress_code_colors,
        live_stream_enabled, live_stream_url, music_enabled, music_track_path,
        rsvp_deadline, guest_title_default, allow_guest_message)
     values
       ($1, 'editorial-ivory', $2::jsonb, $3::jsonb, $4::jsonb,
        true, $5, $6::text[],
        false, null, false, null,
        $7::date, 'bapak', true)
     on conflict (invitation_id) do update set
       theme_key = excluded.theme_key,
       design_tokens = excluded.design_tokens,
       section_order = excluded.section_order,
       section_visibility = excluded.section_visibility,
       dress_code_enabled = excluded.dress_code_enabled,
       dress_code_text = excluded.dress_code_text,
       dress_code_colors = excluded.dress_code_colors,
       live_stream_enabled = excluded.live_stream_enabled,
       live_stream_url = excluded.live_stream_url,
       music_enabled = excluded.music_enabled,
       music_track_path = excluded.music_track_path,
       rsvp_deadline = excluded.rsvp_deadline,
       guest_title_default = excluded.guest_title_default,
       allow_guest_message = excluded.allow_guest_message`,
    [
      invitationId,
      JSON.stringify(DESIGN_TOKENS),
      JSON.stringify(SECTION_ORDER),
      JSON.stringify(SECTION_VISIBILITY),
      "Nuansa earthy: cokelat, krem, dan sage.",
      ["#9a6b3f", "#e8ddc9", "#8a9a7b"],
      "2026-12-05",
    ],
  );

  // Events selalu dibuat ulang: id baru memudahkan penataan ulang jadwal.
  await client.query("delete from public.events where invitation_id = $1", [invitationId]);

  const eventRows = await client.query<{ id: string; kind: string }>(
    `insert into public.events
       (invitation_id, kind, title, starts_at, ends_at, venue_name, address,
        maps_url, maps_lat, maps_lng, sort_order, is_active)
     values
       ($1, 'akad', 'Akad Nikah', $2, $3, $4, $5, $6, -6.208800, 106.845600, 0, true),
       ($1, 'resepsi', 'Resepsi', $7, $8, $9, $10, $11, -6.208800, 106.845600, 1, true)
     returning id, kind`,
    [
      invitationId,
      "2026-12-12T02:00:00.000Z",
      "2026-12-12T03:30:00.000Z",
      "Masjid Al-Azhar",
      "Jl. Sisingamangaraja No. 1, Kebayoran Baru, Jakarta Selatan",
      "https://maps.google.com/?q=-6.2088,106.8456",
      "2026-12-12T04:00:00.000Z",
      "2026-12-12T07:00:00.000Z",
      "Balai Kartini",
      "Jl. Jend. Gatot Subroto No. 37, Jakarta Selatan",
      "https://maps.google.com/?q=-6.2088,106.8456",
    ],
  );

  const eventIds = new Map(eventRows.rows.map((row) => [row.kind, row.id]));

  const guestIds = new Map<string, string>();
  for (const guest of GUESTS) {
    const inserted = await client.query<{ id: string }>(
      `insert into public.guests
         (invitation_id, slug, name, title, category, seats, delivery, sent_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (invitation_id, slug) do update set
         name = excluded.name,
         title = excluded.title,
         category = excluded.category,
         seats = excluded.seats,
         delivery = excluded.delivery,
         sent_at = excluded.sent_at,
         deleted_at = null
       returning id`,
      [
        invitationId,
        guest.slug,
        guest.name,
        guest.title,
        guest.category,
        guest.seats,
        guest.delivery,
        guest.sentAt,
      ],
    );
    guestIds.set(guest.slug, inserted.rows[0].id);
  }

  // guest_events dibersihkan lewat cascade saat events dihapus, lalu diisi ulang.
  for (const guest of GUESTS) {
    const guestId = guestIds.get(guest.slug);
    if (!guestId) continue;
    for (const kind of guest.events) {
      const eventId = eventIds.get(kind);
      if (!eventId) continue;
      await client.query(
        `insert into public.guest_events (guest_id, event_id)
         values ($1, $2)
         on conflict do nothing`,
        [guestId, eventId],
      );
    }
  }

  await client.query("delete from public.gifts where invitation_id = $1", [invitationId]);
  await client.query(
    `insert into public.gifts
       (invitation_id, kind, provider, account_number, account_name, address, sort_order)
     values
       ($1, 'bank', 'BCA', '1234567890', 'Rangga Pratama', null, 0),
       ($1, 'ewallet', 'GoPay', '081234567890', 'Ayu Lestari', null, 1)`,
    [invitationId],
  );

  await client.query("delete from public.media where invitation_id = $1", [invitationId]);
  for (const item of DEMO_MEDIA) {
    await client.query(
      `insert into public.media
         (invitation_id, kind, storage_path, caption, width, height, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        invitationId,
        item.kind,
        `${invitationId}/${item.file}`,
        item.caption,
        item.width,
        item.height,
        item.sortOrder,
      ],
    );
  }
  await uploadDemoMedia(invitationId);

  await client.query("delete from public.wishes where invitation_id = $1", [invitationId]);
  for (const wish of WISHES) {
    await client.query(
      `insert into public.wishes (invitation_id, guest_id, name, message, status)
       values ($1, $2, $3, $4, $5)`,
      [
        invitationId,
        wish.guestSlug ? guestIds.get(wish.guestSlug) ?? null : null,
        wish.name,
        wish.message,
        wish.status,
      ],
    );
  }

  await client.query("commit");
  return { invitationId };
}

async function report(client: Client, invitationId: string) {
  const counts = await client.query<{
    events: number;
    guests: number;
    gifts: number;
    media: number;
    wishes: number;
    views: number;
  }>(
    `select
       (select count(*)::int from public.events where invitation_id = $1) as events,
       (select count(*)::int from public.guests where invitation_id = $1) as guests,
       (select count(*)::int from public.gifts where invitation_id = $1) as gifts,
       (select count(*)::int from public.media where invitation_id = $1) as media,
       (select count(*)::int from public.wishes where invitation_id = $1) as wishes,
       (select count(*)::int from public.invitation_views where invitation_id = $1) as views`,
    [invitationId],
  );

  const row = counts.rows[0];
  console.log(
    `demo-undangan: events=${row.events} guests=${row.guests} gifts=${row.gifts} media=${row.media} wishes=${row.wishes} views=${row.views}`,
  );
}

async function main() {
  const connectionString = process.env.DIRECT_URL;
  if (!connectionString || connectionString.includes("CHANGE_ME")) {
    throw new Error("DIRECT_URL belum diisi di .env");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const { invitationId } = await seed(client);
    await report(client, invitationId);
    console.log(`seed demo selesai: /demo-undangan (invitation ${invitationId.slice(0, 8)}…)`);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
