import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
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

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <p className="text-xs uppercase tracking-wide text-neutral-400">Ringkasan undangan</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {invitation.groom_nickname} &amp; {invitation.bride_nickname}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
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
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-neutral-500">Status</dt>
            <dd className="font-medium">{invitation.status}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Peran Anda</dt>
            <dd className="font-medium">{role}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">ID undangan</dt>
            <dd className="font-mono text-xs break-all">{invitation.id}</dd>
          </div>
        </dl>
      </div>
      <p className="text-sm text-neutral-600">
        Kelola undangan lewat tab di atas: Editor, Acara, Tamu, Tema, dan RSVP
        &amp; Ucapan.
      </p>
    </div>
  );
}
