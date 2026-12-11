import Link from "next/link";
import { requireUser, type MemberRole } from "@/lib/dashboard/guard";
import { invitationStatusLabel, memberRoleLabel } from "@/lib/dashboard/labels";
import { createServerClient } from "@/lib/supabase/server";
import { CreateInvitationForm } from "./create-invitation-form";
import { InvitationActions } from "./invitation-actions";

interface InvitationSummary {
  id: string;
  slug: string;
  status: string;
  groom_nickname: string;
  bride_nickname: string;
  deleted_at: string | null;
}

interface RawMembershipRow {
  role: MemberRole;
  // Tanpa tipe database hasil generate, supabase-js menebak relasi many-to-one
  // sebagai array. Runtime-nya objek; keduanya ditangani di bawah.
  invitation: InvitationSummary | InvitationSummary[] | null;
}

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const supabase = await createServerClient();

  // RLS: hanya baris keanggotaan milik user ini, dan hanya undangan yang ia
  // anggotai (policy invitations_select_member).
  const { data, error } = await supabase
    .from("invitation_members")
    .select(
      "role, invitation:invitations!inner(id, slug, status, groom_nickname, bride_nickname, deleted_at)",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  const rows = ((data ?? []) as unknown as RawMembershipRow[]).flatMap((row) => {
    const invitation = Array.isArray(row.invitation) ? row.invitation[0] : row.invitation;
    if (!invitation || invitation.deleted_at !== null) return [];
    return [{ role: row.role, invitation }];
  });

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-4xl leading-none tracking-[-0.035em] sm:text-5xl">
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
          <p className="bp-label">
            {rows.length} undangan
          </p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Gagal memuat daftar undangan.{" "}
          <Link href="/dashboard" className="font-medium underline underline-offset-4">
            Muat ulang
          </Link>
          .
        </p>
      ) : rows.length === 0 ? (
        <CreateInvitationForm />
      ) : (
        <details className="border-y border-[var(--bp-line)] py-3">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-[var(--bp-ink)]">
            Buat undangan baru
          </summary>
          <div className="pt-4">
            <CreateInvitationForm plain />
          </div>
        </details>
      )}

      {!error && rows.length > 0 ? (
        <ul className="border-t border-[var(--bp-line)]">
          {rows.map((row) => {
            const invitation = row.invitation;
            if (!invitation) return null;
            return (
              <li key={`${invitation.id}-${invitation.status}`} className="border-b border-[var(--bp-line)]">
                <Link
                  href={`/dashboard/${invitation.id}`}
                  className="grid gap-3 py-5 transition hover:bg-[var(--bp-stub)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6"
                >
                  <div className="min-w-0">
                    <p className="bp-label">Undangan</p>
                    <p className="mt-1 font-[family-name:var(--font-display)] text-2xl leading-tight tracking-[-0.02em]">
                      {invitation.groom_nickname} &amp; {invitation.bride_nickname}
                    </p>
                    <p className="mt-1 text-sm text-[var(--bp-muted)]">
                      /{invitation.slug} · Peran {memberRoleLabel(row.role)}
                    </p>
                  </div>
                  <span className="w-fit rounded-full border border-[var(--bp-teal)] px-3 py-1 font-[family-name:var(--font-code)] text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--bp-teal)]">
                    {invitationStatusLabel(invitation.status)}
                  </span>
                </Link>
                {row.role === "owner" ? (
                  <InvitationActions
                    invitationId={invitation.id}
                    name={`${invitation.groom_nickname} & ${invitation.bride_nickname}`}
                    archived={invitation.status === "archived"}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
