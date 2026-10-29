import Link from "next/link";
import { requireUser, type MemberRole } from "@/lib/dashboard/guard";
import { invitationStatusLabel, memberRoleLabel } from "@/lib/dashboard/labels";
import { createServerClient } from "@/lib/supabase/server";
import { CreateInvitationForm } from "./create-invitation-form";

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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-1 max-w-prose text-sm text-neutral-600">
          {rows.length > 0
            ? "Pilih undangan yang ingin dikelola."
            : "Belum ada undangan yang bisa dikelola."}
        </p>
      </div>

      {rows.length === 0 ? (
        <CreateInvitationForm />
      ) : (
        <details className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
          <summary className="cursor-pointer text-sm font-medium text-neutral-800">
            Buat undangan baru
          </summary>
          <div className="mt-4">
            <CreateInvitationForm plain />
          </div>
        </details>
      )}

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Gagal memuat daftar undangan. Coba muat ulang halaman.
        </p>
      ) : null}

      {rows.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((row) => {
            const invitation = row.invitation;
            if (!invitation) return null;
            return (
              <li key={invitation.id}>
                <Link
                  href={`/dashboard/${invitation.id}`}
                  className="block h-full rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm transition hover:border-neutral-400"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium">
                      {invitation.groom_nickname} &amp; {invitation.bride_nickname}
                    </p>
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600">
                      {invitationStatusLabel(invitation.status)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-neutral-500">/{invitation.slug}</p>
                  <p className="mt-3 text-xs uppercase tracking-wide text-neutral-600">
                    Peran: {memberRoleLabel(row.role)}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
