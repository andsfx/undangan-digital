import Link from "next/link";
import type { CSSProperties } from "react";
import { requireUser, type MemberRole } from "@/lib/dashboard/guard";
import { invitationStatusLabel, memberRoleLabel } from "@/lib/dashboard/labels";
import { formatShortDate } from "@/lib/invitation/format";
import { createServerClient } from "@/lib/supabase/server";
import { CreateInvitationForm } from "./create-invitation-form";
import { CreateInvitationToggle } from "./create-invitation-toggle";
import { InvitationActions } from "./invitation-actions";

interface InvitationSummary {
  id: string;
  slug: string;
  status: string;
  groom_nickname: string;
  bride_nickname: string;
  activated_at: string | null;
  deleted_at: string | null;
}

interface RawMembershipRow {
  role: MemberRole;
  // Tanpa tipe database hasil generate, supabase-js menebak relasi many-to-one
  // sebagai array. Runtime-nya objek; keduanya ditangani di bawah.
  invitation: InvitationSummary | InvitationSummary[] | null;
}

interface EventRow {
  invitation_id: string;
  starts_at: string;
  is_active: boolean;
}

interface GuestCountRow {
  invitation_id: string;
}

interface RsvpCountRow {
  guest_id: string;
  guest: { invitation_id: string; deleted_at: string | null } | { invitation_id: string; deleted_at: string | null }[] | null;
}

interface InvitationStats {
  nextEvent: string | null;
  guestCount: number;
  rsvpCount: number;
}

function unwrap<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const supabase = await createServerClient();

  // RLS: hanya baris keanggotaan milik user ini, dan hanya undangan yang ia
  // anggotai (policy invitations_select_member).
  const { data, error } = await supabase
    .from("invitation_members")
    .select(
      "role, invitation:invitations!inner(id, slug, status, groom_nickname, bride_nickname, activated_at, deleted_at)",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  const rows = ((data ?? []) as unknown as RawMembershipRow[]).flatMap((row) => {
    const invitation = unwrap(row.invitation);
    if (!invitation || invitation.deleted_at !== null) return [];
    return [{ role: row.role, invitation }];
  });

  const statsByInvitation = new Map<string, InvitationStats>();
  const invitationIds = rows.map((row) => row.invitation.id);

  if (invitationIds.length > 0) {
    // Tiga query ringan paralel per daftar; RLS membatasi ke undangan yang
    // boleh dibaca user ini.
    const [eventsResult, guestsResult, rsvpResult] = await Promise.all([
      supabase
        .from("events")
        .select("invitation_id, starts_at, is_active")
        .in("invitation_id", invitationIds)
        .eq("is_active", true)
        .order("starts_at", { ascending: true }),
      supabase
        .from("guests")
        .select("invitation_id")
        .in("invitation_id", invitationIds)
        .is("deleted_at", null),
      supabase
        .from("rsvp")
        .select("guest_id, guest:guests!inner(invitation_id, deleted_at)")
        .in("guest.invitation_id", invitationIds)
        .is("guest.deleted_at", null),
    ]);

    for (const id of invitationIds) {
      statsByInvitation.set(id, { nextEvent: null, guestCount: 0, rsvpCount: 0 });
    }

    // Events sudah terurut naik; acara aktif pertama tiap undangan = terdekat.
    for (const event of (eventsResult.data ?? []) as EventRow[]) {
      const stats = statsByInvitation.get(event.invitation_id);
      if (!stats || !event.is_active || stats.nextEvent !== null) continue;
      stats.nextEvent = event.starts_at;
    }

    for (const guest of (guestsResult.data ?? []) as GuestCountRow[]) {
      const stats = statsByInvitation.get(guest.invitation_id);
      if (stats) stats.guestCount += 1;
    }

    // Satu tamu bisa RSVP untuk akad dan resepsi; hitung tamu unik per undangan.
    const rsvpGuestsByInvitation = new Map<string, Set<string>>();
    for (const row of (rsvpResult.data ?? []) as unknown as RsvpCountRow[]) {
      const guest = unwrap(row.guest);
      if (!guest || guest.deleted_at !== null) continue;
      let seen = rsvpGuestsByInvitation.get(guest.invitation_id);
      if (!seen) {
        seen = new Set<string>();
        rsvpGuestsByInvitation.set(guest.invitation_id, seen);
      }
      seen.add(row.guest_id);
    }
    for (const [invitationId, seen] of rsvpGuestsByInvitation) {
      const stats = statsByInvitation.get(invitationId);
      if (stats) stats.rsvpCount = seen.size;
    }
  }

  return (
    <div className="space-y-6">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Manifest</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-4xl font-semibold leading-none tracking-[-0.035em] sm:text-5xl">
            Undangan saya
          </h1>
          <p className="mt-2 max-w-prose text-sm text-[var(--bp-muted)]">
            {error
              ? "Daftar undangan gagal dimuat."
              : rows.length > 0
                ? "Pilih undangan yang ingin kamu kelola."
                : "Belum ada undangan yang bisa dikelola."}
          </p>
        </div>
        {!error && rows.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="bp-label">{rows.length} undangan</p>
            <CreateInvitationToggle />
          </div>
        ) : null}
      </header>

      {error ? (
        <p role="alert" className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          Gagal memuat daftar undangan.{" "}
          <Link href="/dashboard" className="font-medium underline underline-offset-4">
            Muat ulang
          </Link>
          .
        </p>
      ) : rows.length === 0 ? (
        <CreateInvitationForm />
      ) : null}

      {!error && rows.length > 0 ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {rows.map((row) => {
            const invitation = row.invitation;
            if (!invitation) return null;
            const stats = statsByInvitation.get(invitation.id) ?? {
              nextEvent: null,
              guestCount: 0,
              rsvpCount: 0,
            };
            const active = invitation.status === "active";
            return (
              <li
                key={`${invitation.id}-${invitation.status}`}
                className="bp-ticket-card flex flex-col"
              >
                <div className="bp-ticket-head-bar">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`bp-badge ${active ? "bp-badge--gold-solid" : "bp-badge--light"}`}
                    >
                      {invitationStatusLabel(invitation.status)}
                    </span>
                    <span
                      className={`bp-badge ${
                        invitation.activated_at ? "bp-badge--gold-solid" : "bp-badge--light"
                      }`}
                    >
                      {invitation.activated_at ? "Paket Lengkap" : "Draf Gratis"}
                    </span>
                  </div>
                  <span className="font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.12em] text-[var(--bp-light)]">
                    Peran {memberRoleLabel(row.role)}
                  </span>
                </div>

                <Link
                  href={`/dashboard/${invitation.id}`}
                  className="block flex-1 px-5 py-5 transition-colors hover:bg-[var(--bp-stub)]/50 sm:px-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight tracking-[-0.02em]">
                      {invitation.groom_nickname}{" "}
                      <span className="font-normal italic text-[var(--bp-gold-text)]">&amp;</span>{" "}
                      {invitation.bride_nickname}
                    </p>
                    <span
                      aria-hidden="true"
                      className="font-[family-name:var(--font-code)] text-xs font-medium text-[var(--bp-gold-text)]"
                    >
                      Kelola →
                    </span>
                  </div>
                  <p className="mt-1 font-[family-name:var(--font-code)] text-xs text-[var(--bp-muted)]">
                    /{invitation.slug}
                  </p>
                </Link>

                <div
                  className="bp-perf-divider"
                  aria-hidden="true"
                  style={{ "--bp-perf-notch": "var(--bp-paper)" } as CSSProperties}
                />

                <div className="flex flex-1 flex-col justify-between bg-[var(--bp-stub)]/55">
                  <dl className="grid grid-cols-3 gap-2 px-5 pt-4 text-sm sm:px-6">
                    <div className="min-w-0">
                      <dt className="bp-label">Acara terdekat</dt>
                      <dd className="mt-1 truncate font-medium text-[var(--bp-ink)]">
                        {stats.nextEvent ? formatShortDate(stats.nextEvent) : "Belum ada"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="bp-label">Tamu</dt>
                      <dd className="mt-1 tabular-nums font-medium text-[var(--bp-ink)]">
                        {stats.guestCount}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="bp-label">RSVP</dt>
                      <dd className="mt-1 tabular-nums font-medium text-[var(--bp-ink)]">
                        {stats.rsvpCount}
                      </dd>
                    </div>
                  </dl>
                  {row.role === "owner" ? (
                    <div className="mt-4 border-t border-[var(--bp-line)] px-5 pb-4 pt-3 sm:px-6">
                      <InvitationActions
                        invitationId={invitation.id}
                        name={`${invitation.groom_nickname} & ${invitation.bride_nickname}`}
                        archived={invitation.status === "archived"}
                      />
                    </div>
                  ) : (
                    <div className="h-4" />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
