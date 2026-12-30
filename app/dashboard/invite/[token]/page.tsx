import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/dashboard/guard";
import { memberRoleLabel } from "@/lib/dashboard/labels";
import { inviteIsOpen } from "@/lib/dashboard/member-rules";
import { formatEventDay } from "@/lib/invitation/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { AcceptInviteForm } from "./accept-invite-form";

const TOKEN_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface InviteRow {
  id: string;
  invitation_id: string;
  email: string;
  role: string;
  accepted_at: string | null;
  expires_at: string;
}

interface InvitationRow {
  id: string;
  groom_nickname: string;
  bride_nickname: string;
  owner_id: string;
  deleted_at: string | null;
}

export const metadata: Metadata = {
  title: "Terima undangan tim",
  robots: { index: false, follow: false },
};

/** Kerangka jawaban singkat: satu label, satu judul, satu isi. */
function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="bp-ticket-card overflow-hidden">
      <div className="bp-ticket-head-bar">
        <span className="bp-label bp-label--light">Undangan tim</span>
      </div>
      <div className="p-6 sm:p-8">
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-none tracking-[-0.015em]">
          {title}
        </h1>
        <div className="mt-3 space-y-4 text-sm text-[var(--bp-muted)]">{children}</div>
      </div>
    </section>
  );
}

/**
 * Halaman penerimaan undangan tim. Penerima belum menjadi anggota, jadi baris
 * undangan dibaca lewat service role; verifikasi email dan klaim atomik tetap
 * dijalankan ulang oleh `acceptInvite` saat tombol ditekan.
 *
 * Token tidak pernah dikirim ke halaman lain: hanya halaman ini yang membacanya,
 * dan hanya untuk token di URL.
 */
export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!TOKEN_PATTERN.test(token)) notFound();

  // Layout dashboard sudah menjaga sesi; guard di sini memastikan redirect
  // `next` kembali ke halaman ini setelah login, bukan ke /dashboard.
  const user = await requireUser(`/dashboard/invite/${token}`);

  // Service role wajib di sini: penerima belum menjadi anggota. Tanpa kunci itu
  // halaman tidak boleh 500, cukup menjelaskan bahwa tautan belum bisa dibuka.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <Notice title="Tautan belum bisa dibuka">
        <p>
          Penerimaan undangan tim sedang tidak tersedia di lingkungan ini. Hubungi pemilik
          undangan untuk memberi akses secara langsung.
        </p>
        <Link href="/dashboard" className="bp-button inline-flex">
          Kembali ke undangan saya
        </Link>
      </Notice>
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("invitation_invites")
    .select("id, invitation_id, email, role, accepted_at, expires_at")
    .eq("token", token)
    .maybeSingle();

  const invite = data as InviteRow | null;
  if (error || !invite) {
    return (
      <Notice title="Tautan tidak ditemukan">
        <p>Undangan ini mungkin sudah dicabut pemiliknya. Minta tautan baru, lalu buka lagi.</p>
        <Link href="/dashboard" className="bp-button inline-flex">
          Kembali ke undangan saya
        </Link>
      </Notice>
    );
  }

  const sessionEmail = user.email?.toLowerCase() ?? "";
  if (sessionEmail.length === 0 || sessionEmail !== invite.email) {
    // Dibalas sebelum undangan, profil, atau detail pasangan dibaca: akun yang
    // salah tidak boleh tahu undangan ini milik siapa atau untuk email apa.
    return (
      <Notice title="Undangan ini untuk akun lain">
        <p>
          Anda sedang masuk sebagai {sessionEmail || "akun tanpa email"}. Tautan undangan tim hanya
          bisa dipakai oleh akun yang diundang.
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(`/dashboard/invite/${token}`)}`}
          className="bp-button inline-flex"
        >
          Masuk dengan akun yang diundang
        </Link>
        <p className="text-xs">
          Masuk akan mengganti akun yang sekarang aktif. Setelah masuk, Anda kembali ke halaman ini.
        </p>
      </Notice>
    );
  }

  const { data: invitationData } = await admin
    .from("invitations")
    .select("id, groom_nickname, bride_nickname, owner_id, deleted_at")
    .eq("id", invite.invitation_id)
    .maybeSingle();

  const invitation = invitationData as InvitationRow | null;
  if (!invitation || invitation.deleted_at !== null) {
    return (
      <Notice title="Undangan sudah tidak tersedia">
        <p>Pemilik undangan sudah menghapus undangan ini. Tidak ada akses yang bisa diberikan.</p>
        <Link href="/dashboard" className="bp-button inline-flex">
          Kembali ke undangan saya
        </Link>
      </Notice>
    );
  }

  const couple = `${invitation.groom_nickname} & ${invitation.bride_nickname}`;
  const roleLabel = memberRoleLabel(invite.role);

  // Undangan yang sudah diterima hanya berarti "akses aktif" kalau baris
  // keanggotaannya masih ada. Pemilik bisa mencabut akses setelah penerimaan.
  let membershipExists = false;
  if (invite.accepted_at !== null) {
    const { data: membershipRows, error: membershipError } = await admin
      .from("invitation_members")
      .select("role")
      .eq("invitation_id", invite.invitation_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) {
      return (
        <Notice title="Status akses gagal diperiksa">
          <p>
            Kami tidak bisa memastikan apakah akses Anda masih aktif. Coba muat ulang halaman ini,
            atau hubungi pemilik undangan.
          </p>
          <Link href="/dashboard" className="bp-button inline-flex">
            Kembali ke undangan saya
          </Link>
        </Notice>
      );
    }
    membershipExists = membershipRows !== null;
  }

  const { data: ownerData } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", invitation.owner_id)
    .maybeSingle();

  const inviterName = (ownerData as { full_name: string | null } | null)?.full_name?.trim();

  let status: ReactNode;
  if (invite.accepted_at !== null && !membershipExists) {
    status = (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-[var(--bp-ink)]">
          Akses Anda ke undangan {couple} sudah dicabut pemiliknya. Tautan ini tidak memberi akses
          lagi. Hubungi {inviterName ?? "pemilik undangan"} bila akses perlu dipulihkan.
        </p>
        <Link href="/dashboard" className="bp-button bp-button--ghost inline-flex">
          Kembali ke undangan saya
        </Link>
      </div>
    );
  } else if (invite.accepted_at !== null) {
    status = (
      <div className="space-y-3">
        <p role="status" className="text-sm text-[var(--bp-ink)] text-balance">
          Undangan ini sudah diterima pada {formatEventDay(invite.accepted_at)}, dan akses Anda
          masih aktif.
        </p>
        <Link href={`/dashboard/${invite.invitation_id}`} className="bp-button inline-flex">
          Buka undangan {couple}
        </Link>
      </div>
    );
  } else if (!inviteIsOpen(invite)) {
    status = (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-[var(--bp-ink)]">
          Tautan ini kedaluwarsa pada {formatEventDay(invite.expires_at)}. Minta{" "}
          {inviterName ?? "pemilik undangan"} membuat undangan baru.
        </p>
        <Link href="/dashboard" className="bp-button bp-button--ghost inline-flex">
          Kembali ke undangan saya
        </Link>
      </div>
    );
  } else {
    status = (
      <AcceptInviteForm
        token={token}
        inviterName={inviterName ?? "pemilik undangan"}
        couple={couple}
      />
    );
  }

  return (
    <section className="bp-ticket-card overflow-hidden">
      <div className="bp-ticket-head-bar">
        <span className="bp-label bp-label--light">Undangan tim</span>
        <span className="bp-badge bp-badge--light">{roleLabel}</span>
      </div>
      <header className="px-6 py-5 sm:px-8">
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-none tracking-[-0.015em] sm:text-4xl">
          {couple}
        </h1>
        <p className="mt-3 max-w-prose text-sm text-[var(--bp-ink)]">
          {inviterName ? `${inviterName} mengundang Anda` : "Anda diundang"} untuk ikut mengelola
          undangan ini. Peran yang diberikan: {roleLabel}.
        </p>
      </header>

      <dl className="grid border-t border-[var(--bp-line)] sm:grid-cols-2">
        <div className="border-b border-[var(--bp-line)] p-5 sm:border-r sm:border-b-0 sm:px-6">
          <dt className="bp-label">Email yang diundang</dt>
          <dd className="mt-2 break-words text-sm font-medium">{invite.email}</dd>
        </div>
        <div className="p-5 sm:px-6">
          <dt className="bp-label">Tautan berlaku sampai</dt>
          <dd className="mt-2 text-sm font-medium">{formatEventDay(invite.expires_at)}</dd>
        </div>
      </dl>

      <div className="space-y-4 p-6 sm:p-8">{status}</div>
    </section>
  );
}
