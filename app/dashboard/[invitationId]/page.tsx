import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import { memberRoleLabel } from "@/lib/dashboard/labels";
import { activeRsvpRows } from "@/lib/dashboard/rsvp-utils";
import { lastWibDays, viewDayLabel } from "@/lib/dashboard/views";
import { buildReadinessChecklist } from "@/lib/dashboard/workspace-utils";
import { getIpHashSalt } from "@/lib/http/ip";
import { formatShortDate } from "@/lib/invitation/format";
import { createServerClient } from "@/lib/supabase/server";
import { readAllRows } from "@/lib/supabase/pagination";

interface InvitationRow {
  id: string;
  slug: string;
  status: string;
  groom_nickname: string;
  bride_nickname: string;
  groom_full_name: string | null;
  bride_full_name: string | null;
  groom_parents: string | null;
  bride_parents: string | null;
  cover_photo_path: string | null;
  published_at: string | null;
  activated_at: string | null;
  deleted_at: string | null;
}

interface EventRow {
  id: string;
  title: string;
  kind: string;
  starts_at: string;
  is_active: boolean;
  sort_order: number;
}

interface RsvpRow {
  guest_id: string;
  attendance: string;
  guest?: { deleted_at: string | null } | { deleted_at: string | null }[] | null;
}

interface ViewStatsRow {
  total_views: number | string;
  recent_views: number | string;
  daily_counts: { day: string; count: number | string }[] | null;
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
      "id, slug, status, groom_nickname, bride_nickname, groom_full_name, bride_full_name, groom_parents, bride_parents, cover_photo_path, published_at, activated_at, deleted_at",
    )
    .eq("id", invitationId)
    .maybeSingle();

  const invitation = data as InvitationRow | null;

  if (error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const viewDays = lastWibDays();

  const [
    eventsResult,
    guestsResult,
    wishesResult,
    viewStatsResult,
    mediaResult,
    giftsResult,
    settingsResult,
  ] = await Promise.all([
    readAllRows((afterId, pageSize) => {
      const query = supabase.from("events")
        .select("id, title, kind, starts_at, is_active, sort_order")
        .eq("invitation_id", invitationId)
        .order("id", { ascending: true })
        .limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    }),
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
    supabase.rpc("get_invitation_view_stats", { p_invitation: invitationId }),
    supabase
      .from("media")
      .select("id", { count: "exact", head: true })
      .eq("invitation_id", invitationId),
    supabase
      .from("gifts")
      .select("id", { count: "exact", head: true })
      .eq("invitation_id", invitationId),
    supabase
      .from("invitation_settings")
      .select("theme_key")
      .eq("invitation_id", invitationId)
      .maybeSingle(),
  ]);

  const events = ((eventsResult.data ?? []) as EventRow[])
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  const activeEvents = events.filter((event) => event.is_active);
  const guestCount = guestsResult.count ?? 0;
  const pendingWishes = wishesResult.count ?? 0;
  const mediaCount = mediaResult.count ?? 0;
  const giftsCount = giftsResult.count ?? 0;
  const themeKey =
    (settingsResult.data as { theme_key: string } | null)?.theme_key ?? null;
  const readiness = buildReadinessChecklist({
    groomNickname: invitation.groom_nickname,
    brideNickname: invitation.bride_nickname,
    groomFullName: invitation.groom_full_name,
    brideFullName: invitation.bride_full_name,
    groomParents: invitation.groom_parents,
    brideParents: invitation.bride_parents,
    coverPhotoPath: invitation.cover_photo_path,
    activeEventsCount: activeEvents.length,
    mediaCount,
    giftsCount,
    themeConfigured: Boolean(themeKey) && themeKey !== "editorial-ivory",
    status: invitation.status,
    activatedAt: invitation.activated_at,
    guestCount,
  });
  const viewStatsRows = (viewStatsResult.data ?? []) as ViewStatsRow[];
  const viewStats = viewStatsRows[0];
  const viewsError = Boolean(viewStatsResult.error) || !viewStats;
  const totalViews = Number(viewStats?.total_views ?? 0);
  const dailyCountByDay = new Map(
    (viewStats?.daily_counts ?? []).map((entry) => [entry.day, Number(entry.count)]),
  );
  const dailyViews = viewDays.map((date) => ({
    date,
    count: dailyCountByDay.get(date) ?? 0,
  }));
  const recentViews = Number(viewStats?.recent_views ?? 0);
  const maxDailyViews = Math.max(1, ...dailyViews.map((day) => day.count));
  const trackingEnabled = Boolean(getIpHashSalt());

  const eventIds = events.map((event) => event.id);
  let rsvpData: RsvpRow[] = [];
  let rsvpLoadError = false;
  if (eventIds.length) {
    const filtered = await readAllRows((afterId, pageSize) => {
      const query = supabase.from("rsvp")
        .select("id, guest_id, attendance, guest:guests!inner(deleted_at)")
        .in("event_id", eventIds)
        .is("guest.deleted_at", null)
        .order("id", { ascending: true })
        .limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    });
    if (!filtered.error) {
      rsvpData = (filtered.data ?? []) as RsvpRow[];
    } else {
      // PostgREST bisa menolak filter embedded; muat ulang tanpa filter lalu
      // saring di memori agar angka tetap akurat, bukan diam-diam 0.
      console.error("[dashboard] filter rsvp soft-delete gagal:", filtered.error.message);
      const fallback = await readAllRows((afterId, pageSize) => {
        const query = supabase.from("rsvp")
          .select("id, guest_id, attendance, guest:guests(deleted_at)")
          .in("event_id", eventIds)
          .order("id", { ascending: true })
          .limit(pageSize);
        return afterId === null ? query : query.gt("id", afterId);
      });
      if (fallback.error) {
        console.error("[dashboard] gagal memuat rsvp:", fallback.error.message);
        rsvpLoadError = true;
      }
      rsvpData = (fallback.data ?? []) as RsvpRow[];
    }
  }

  // Tamu soft-delete tidak ikut hitungan walau baris rsvp-nya tersisa.
  const rsvpRows = activeRsvpRows(rsvpData);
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
    nextAction = invitation.activated_at
      ? {
          label: "Publikasikan undangan",
          href: `/dashboard/${invitationId}/edit`,
          detail: "Undangan masih draf. Publikasikan agar tamu bisa membuka tautan.",
        }
      : {
          label: "Buka halaman publikasi",
          href: `/dashboard/${invitationId}/edit`,
          detail:
            "Undangan masih Draf Gratis. Minta admin mengaktifkan Paket Lengkap sebelum undangan bisa dipublikasikan.",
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
      {/* Strip navy + badge sudah tampil di Context Bar di atas halaman ini. */}
      <header className="px-6 pt-6 sm:px-8">
        <p className="bp-label">Manifest undangan</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-4xl font-semibold leading-none tracking-[-0.015em] sm:text-5xl">
          {invitation.groom_nickname}{" "}
          <span className="font-normal italic text-[var(--bp-gold-text)]">&amp;</span>{" "}
          {invitation.bride_nickname}
        </h1>
        <p className="mt-2 text-sm text-[var(--bp-muted)]">
          <Link
            href={
              invitation.status === "active"
                ? `/${invitation.slug}`
                : `/dashboard/${invitationId}/preview`
            }
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center font-[family-name:var(--font-code)] font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
          >
            {invitation.status === "active"
              ? `/${invitation.slug}`
              : "Pratinjau undangan"}
          </Link>
        </p>
      </header>

      <div className="px-4 pb-4 sm:px-6">
        <dl className="bp-solari-band grid sm:grid-cols-3">
          <div className="border-b border-[rgba(246,245,241,0.14)] p-5 sm:border-b-0 sm:border-r sm:px-6">
            <dt className="bp-label bp-label--light">Tamu</dt>
            <dd className="bp-kpi-num mt-2 font-[family-name:var(--font-display)] text-4xl font-semibold leading-none tabular-nums text-[var(--bp-paper)] sm:text-5xl">
              {guestCount}
            </dd>
          </div>
          <div className="border-b border-[rgba(246,245,241,0.14)] p-5 sm:border-b-0 sm:border-r sm:px-6">
            <dt className="bp-label bp-label--light">Sudah RSVP</dt>
            <dd className="bp-kpi-num mt-2 font-[family-name:var(--font-display)] text-4xl font-semibold leading-none tabular-nums text-[var(--bp-paper)] sm:text-5xl">
              {rsvpGuests}
              <span className="ml-1 font-[family-name:var(--font-ui)] text-sm font-normal text-[var(--bp-light)]">
                / {guestCount}
              </span>
            </dd>
            <p className="mt-1 text-xs text-[var(--bp-light)]">
              {attendingGuests} menyatakan hadir
            </p>
            {rsvpLoadError ? (
              <p role="alert" className="mt-1 text-xs text-red-300">
                Data RSVP gagal dimuat. Muat ulang halaman.
              </p>
            ) : null}
          </div>
          <div className="p-5 sm:px-6">
            <dt className="bp-label bp-label--light">Ucapan menunggu</dt>
            <dd className="bp-kpi-num mt-2 font-[family-name:var(--font-display)] text-4xl font-semibold leading-none tabular-nums text-[var(--bp-paper)] sm:text-5xl">
              {pendingWishes}
            </dd>
          </div>
        </dl>
      </div>

      <section aria-labelledby="visits-heading" className="border-b border-[var(--bp-line)] p-6 sm:p-8">
        <h2 id="visits-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
          Statistik kunjungan
        </h2>
        {!trackingEnabled ? (
          <p role="status" className="mt-3 text-sm text-[var(--bp-muted)]">
            Pencatatan kunjungan belum aktif. Hubungi pengelola untuk mengaktifkannya.
            Data yang sudah tercatat tetap ditampilkan.
          </p>
        ) : null}
        {viewsError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--bp-danger-strong)]">
            Statistik kunjungan gagal dimuat. Coba muat ulang halaman.
          </p>
        ) : (
          <>
            <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
              <div>
                <dt className="bp-label">Total tayangan</dt>
                <dd className="mt-1 text-2xl font-medium tabular-nums">{totalViews.toLocaleString("id-ID")}</dd>
              </div>
              <div>
                <dt className="bp-label">7 hari terakhir</dt>
                <dd className="mt-1 text-2xl font-medium tabular-nums">{recentViews.toLocaleString("id-ID")}</dd>
              </div>
            </dl>
            {totalViews === 0 ? (
              <p role="status" className="mt-4 text-sm text-[var(--bp-muted)]">
                Belum ada kunjungan tercatat. Kunjungan akan muncul setelah tamu membuka undangan aktif.
              </p>
            ) : recentViews === 0 ? (
              <p role="status" className="mt-4 text-sm text-[var(--bp-muted)]">Belum ada kunjungan dalam 7 hari terakhir.</p>
            ) : null}
            <ul aria-label="Tayangan harian dalam 7 hari terakhir, waktu WIB" className="mt-5 space-y-2">
              {dailyViews.map((day) => {
                const peak = day.count > 0 && day.count === maxDailyViews;
                return (
                  <li key={day.date} className="grid grid-cols-[7rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs sm:gap-4">
                    <time dateTime={day.date} className="text-[var(--bp-muted)]">{viewDayLabel(day.date)}</time>
                    <div aria-hidden="true" className="h-3 overflow-hidden rounded-sm bg-[var(--bp-stub)]">
                      <div
                        className={`h-full ${peak ? "bg-[var(--bp-gold)]" : "bg-[var(--bp-deep)]"}`}
                        style={{ width: `${(day.count / maxDailyViews) * 100}%` }}
                      />
                    </div>
                    <span className="text-right tabular-nums">{day.count.toLocaleString("id-ID")}<span className="sr-only"> tayangan</span></span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-xs text-[var(--bp-muted)]">
              Tayangan adalah jumlah kunjungan tercatat, bukan jumlah orang berbeda. Hari dihitung dari pukul 00.00 WIB.
            </p>
          </>
        )}
      </section>

      <section
        aria-labelledby="readiness-heading"
        className="border-b border-[var(--bp-line)] p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="readiness-heading"
            className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]"
          >
            Checklist kesiapan undangan
          </h2>
          <span className="text-sm font-medium tabular-nums text-[var(--bp-muted)]">
            {readiness.completedCount}/{readiness.totalCount} selesai
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Progres kesiapan undangan"
          aria-valuemin={0}
          aria-valuemax={readiness.totalCount}
          aria-valuenow={readiness.completedCount}
          className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--bp-stub)]"
        >
          <div
            className="h-full rounded-full bg-[var(--bp-deep)] transition-[width]"
            style={{ width: `${readiness.percent}%` }}
          />
        </div>
        <ul className="mt-4 divide-y divide-[var(--bp-line)]">
          {readiness.items.map((item) => (
            <li key={item.key} className="flex flex-wrap items-start gap-3 py-3">
              <span
                aria-hidden="true"
                className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                  item.done
                    ? "border-[var(--bp-deep)] bg-[var(--bp-deep)] text-[var(--bp-paper)]"
                    : "border-[var(--bp-line-strong)] text-[var(--bp-muted)]"
                }`}
              >
                {item.done ? "✓" : ""}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[var(--bp-ink)]">
                  {item.label}
                  <span className="sr-only">
                    {item.done ? " — selesai" : " — belum selesai"}
                  </span>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--bp-muted)]">
                  {item.detail}
                </p>
              </div>
              <Link
                href={`/dashboard/${invitationId}${item.href}`}
                className="inline-flex min-h-11 items-center text-xs font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
              >
                {item.done ? "Lihat" : "Lengkapi"}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-[var(--bp-stub)]/50 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="bp-label">Langkah berikutnya</span>
            <p className="mt-2 max-w-prose text-sm text-[var(--bp-ink)]">{nextAction.detail}</p>
          </div>
          <Link href={nextAction.href} className="bp-button shrink-0">
            {nextAction.label}
          </Link>
        </div>
      </section>

      <section className="border-b border-[var(--bp-line)] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Acara
          </h2>
          <Link
            href={`/dashboard/${invitationId}/events`}
            className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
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
