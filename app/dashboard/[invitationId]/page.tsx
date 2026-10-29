import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import { invitationStatusLabel, memberRoleLabel } from "@/lib/dashboard/labels";
import { formatShortDate } from "@/lib/invitation/format";
import { createServerClient } from "@/lib/supabase/server";

interface InvitationRow {
  id: string;
  slug: string;
  status: string;
  groom_nickname: string;
  bride_nickname: string;
  published_at: string | null;
  deleted_at: string | null;
}

interface EventRow {
  id: string;
  title: string;
  kind: string;
  starts_at: string;
  is_active: boolean;
}

interface RsvpRow {
  guest_id: string;
  attendance: string;
}

interface NextAction {
  label: string;
  href: string;
  detail: string;
}

/**
 * Guard dipanggil lagi di page, bukan hanya di layout: navigasi klien antar
 * `[invitationId]` tidak dijamin me-render ulang layout, sedangkan page selalu
 * diambil ulang.
 */
export default async function InvitationOverviewPage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const { role } = await requireMembership(invitationId);

  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("invitations")
    .select(
      "id, slug, status, groom_nickname, bride_nickname, published_at, deleted_at",
    )
    .eq("id", invitationId)
    .maybeSingle();

  const invitation = data as InvitationRow | null;

  if (error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const [eventsResult, guestsResult, wishesResult] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, kind, starts_at, is_active")
      .eq("invitation_id", invitationId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("guests")
      .select("id", { count: "exact", head: true })
      .eq("invitation_id", invitationId)
      .is("deleted_at", null),
    supabase
      .from("wishes")
      .select("id", { count: "exact", head: true })
      .eq("invitation_id", invitationId)
      .eq("status", "pending"),
  ]);

  const events = (eventsResult.data ?? []) as EventRow[];
  const activeEvents = events.filter((event) => event.is_active);
  const guestCount = guestsResult.count ?? 0;
  const pendingWishes = wishesResult.count ?? 0;

  const eventIds = events.map((event) => event.id);
  const rsvpResult = eventIds.length
    ? await supabase.from("rsvp").select("guest_id, attendance").in("event_id", eventIds)
    : { data: [] as RsvpRow[], error: null };

  const rsvpRows = (rsvpResult.data ?? []) as RsvpRow[];
  const rsvpGuests = new Set(rsvpRows.map((row) => row.guest_id)).size;
  const attendingGuests = new Set(
    rsvpRows.filter((row) => row.attendance === "hadir").map((row) => row.guest_id),
  ).size;

  let nextAction: NextAction;
  if (activeEvents.length === 0) {
    nextAction = {
      label: "Tambahkan acara",
      href: `/dashboard/${invitationId}/events`,
      detail: "Undangan butuh minimal satu acara aktif sebelum dipublikasikan.",
    };
  } else if (invitation.status !== "active") {
    nextAction = {
      label: "Publikasikan undangan",
      href: `/dashboard/${invitationId}/edit`,
      detail: "Undangan masih draf. Publikasikan agar tamu bisa membuka tautan.",
    };
  } else if (guestCount === 0) {
    nextAction = {
      label: "Tambahkan tamu",
      href: `/dashboard/${invitationId}/guests`,
      detail: "Buat tautan pribadi untuk setiap tamu, satu per satu atau lewat CSV.",
    };
  } else if (rsvpGuests === 0) {
    nextAction = {
      label: "Bagikan tautan",
      href: `/dashboard/${invitationId}/guests`,
      detail: "Belum ada jawaban RSVP. Kirim tautan pribadi dari tab Tamu.",
    };
  } else if (pendingWishes > 0) {
    nextAction = {
      label: "Moderasi ucapan",
      href: `/dashboard/${invitationId}/wishes`,
      detail: `${pendingWishes} ucapan menunggu ditinjau sebelum tampil di undangan.`,
    };
  } else {
    nextAction = {
      label: "Lihat RSVP",
      href: `/dashboard/${invitationId}/rsvp`,
      detail: "Semua berjalan. Periksa jawaban tamu dan ekspor data bila perlu.",
    };
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <p className="text-xs uppercase tracking-wide text-neutral-600">Ringkasan undangan</p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {invitation.groom_nickname} &amp; {invitation.bride_nickname}
            </h1>
            <p className="mt-1 max-w-prose text-sm text-neutral-600">
              Slug publik:{" "}
              <Link
                href={`/${invitation.slug}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline underline-offset-4"
              >
                /{invitation.slug}
              </Link>
            </p>
          </div>
          <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-700">
            {invitationStatusLabel(invitation.status)}
          </span>
        </div>

        <dl className="mt-5 grid gap-4 border-t border-neutral-200 pt-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-neutral-600">Tamu</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{guestCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-600">Sudah RSVP</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">
              {rsvpGuests}
              <span className="text-sm font-normal text-neutral-500"> / {guestCount}</span>
            </dd>
            <p className="mt-0.5 text-xs text-neutral-500">{attendingGuests} menyatakan hadir</p>
          </div>
          <div>
            <dt className="text-xs text-neutral-600">Ucapan menunggu</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{pendingWishes}</dd>
          </div>
        </dl>

        <p className="mt-4 text-xs text-neutral-500">
          Peran Anda: {memberRoleLabel(role)}
          {invitation.published_at
            ? ` · Dipublikasikan ${formatShortDate(invitation.published_at)}`
            : ""}
        </p>
      </div>

      <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <p className="text-xs uppercase tracking-wide text-neutral-600">Langkah berikutnya</p>
        <p className="mt-1 max-w-prose text-sm text-neutral-700">{nextAction.detail}</p>
        <Link
          href={nextAction.href}
          className="mt-4 inline-flex rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
        >
          {nextAction.label}
        </Link>
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Acara</h2>
          <Link
            href={`/dashboard/${invitationId}/events`}
            className="text-sm font-medium text-neutral-700 underline underline-offset-4 hover:text-neutral-900"
          >
            Kelola acara
          </Link>
        </div>
        {activeEvents.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Belum ada acara aktif.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-100">
            {activeEvents.map((event) => (
              <li key={event.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="font-medium">{event.title}</span>
                <span className="text-neutral-600">{formatShortDate(event.starts_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm text-neutral-600">
        Kelola undangan lewat tab di atas: Editor, Acara, Tamu, Tema, Galeri, Hadiah,
        dan RSVP &amp; Ucapan.
      </p>
    </div>
  );
}
