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
    <div className="bp-panel overflow-hidden">
      <header className="border-b border-[var(--bp-line)] p-6 sm:p-8">
        <span className="bp-label">Manifest undangan</span>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-[family-name:var(--font-display)] text-4xl leading-none tracking-[-0.035em] sm:text-5xl">
              {invitation.groom_nickname} &amp; {invitation.bride_nickname}
            </h1>
            <p className="mt-3 text-sm text-[var(--bp-muted)]">
              <Link
                href={`/${invitation.slug}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline decoration-[var(--bp-sage)] underline-offset-4 hover:text-[var(--bp-ink)]"
              >
                /{invitation.slug}
              </Link>
            </p>
          </div>
          <span className="rounded-full border border-[var(--bp-teal)] px-3 py-1 font-[family-name:var(--font-code)] text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--bp-teal)]">
            {invitationStatusLabel(invitation.status)}
          </span>
        </div>
      </header>

      <dl className="grid border-b border-[var(--bp-line)] sm:grid-cols-3">
        <div className="border-b border-[var(--bp-line)] p-5 sm:border-r sm:border-b-0 sm:px-6">
          <dt className="bp-label">Tamu</dt>
          <dd className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-none tabular-nums">
            {guestCount}
          </dd>
        </div>
        <div className="border-b border-[var(--bp-line)] p-5 sm:border-r sm:border-b-0 sm:px-6">
          <dt className="bp-label">Sudah RSVP</dt>
          <dd className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-none tabular-nums">
            {rsvpGuests}
            <span className="ml-1 font-[family-name:var(--font-ui)] text-sm text-[var(--bp-muted)]">
              / {guestCount}
            </span>
          </dd>
          <p className="mt-1 text-xs text-[var(--bp-muted)]">
            {attendingGuests} menyatakan hadir
          </p>
        </div>
        <div className="p-5 sm:px-6">
          <dt className="bp-label">Ucapan menunggu</dt>
          <dd className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-none tabular-nums">
            {pendingWishes}
          </dd>
        </div>
      </dl>

      <section className="border-b border-[var(--bp-line)] p-6 sm:p-8">
        <span className="bp-label">Langkah berikutnya</span>
        <p className="mt-2 max-w-prose text-sm text-[var(--bp-ink)]">{nextAction.detail}</p>
        <Link href={nextAction.href} className="bp-button mt-4">
          {nextAction.label}
        </Link>
      </section>

      <section className="border-b border-[var(--bp-line)] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-2xl tracking-[-0.02em]">
            Acara
          </h2>
          <Link
            href={`/dashboard/${invitationId}/events`}
            className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-teal)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
          >
            Kelola acara
          </Link>
        </div>
        {activeEvents.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--bp-muted)]">Belum ada acara aktif.</p>
        ) : (
          <ul className="mt-3">
            {activeEvents.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap justify-between gap-2 border-t border-[var(--bp-line)] py-3 text-sm"
              >
                <span className="font-medium">{event.title}</span>
                <span className="text-[var(--bp-muted)]">{formatShortDate(event.starts_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="p-6 text-xs leading-relaxed text-[var(--bp-muted)] sm:px-8">
        Peran Anda: {memberRoleLabel(role)}
        {invitation.published_at
          ? ` · Dipublikasikan ${formatShortDate(invitation.published_at)}`
          : ""}
        . Kelola undangan lewat tab di atas.
      </p>
    </div>
  );
}
