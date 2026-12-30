import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import { createServerClient } from "@/lib/supabase/server";
import type { EditableInvitation } from "./edit-invitation-form";
import { CoverForm } from "./cover-form";
import { EditInvitationForm } from "./edit-invitation-form";
import { PublishForm } from "./publish-form";

const EDITABLE_FIELDS =
  "id, slug, status, groom_nickname, groom_full_name, groom_parents, bride_nickname, bride_full_name, bride_parents, quote_text, quote_source, cover_photo_path, activated_at, deleted_at";

export default async function EditInvitationPage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const { role } = await requireMembership(invitationId);

  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("invitations")
    .select(EDITABLE_FIELDS)
    .eq("id", invitationId)
    .maybeSingle();

  const invitation = data as
    | (EditableInvitation & { activated_at: string | null; deleted_at: string | null })
    | null;

  if (error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Editor</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.015em]">
            Editor undangan
          </h1>
          <p className="mt-1 text-sm text-[var(--bp-muted)]">
            Data ini tampil di halaman publik undangan Anda.
          </p>
        </div>
      </header>

      <EditInvitationForm invitation={invitation} canEdit={role !== "viewer"} />

      <div id="foto-sampul" className="scroll-mt-6">
        <CoverForm
          invitationId={invitationId}
          coverPath={invitation.cover_photo_path}
          canEdit={role !== "viewer"}
        />
      </div>

      {role === "owner" ? (
        <section id="publikasi" className="bp-panel scroll-mt-6 p-6">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Publikasi
          </h2>
          <p className="mt-1 mb-4 text-sm text-[var(--bp-muted)]">
            Setelah aktif, slug tidak bisa diubah lagi.
          </p>
          <PublishForm
            invitationId={invitationId}
            status={invitation.status}
            activated={invitation.activated_at !== null}
          />
        </section>
      ) : null}

      <nav
        aria-label="Langkah berikutnya"
        className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[var(--bp-line)] pt-4 text-sm"
      >
        <Link
          href={`/dashboard/${invitationId}/events`}
          className="inline-flex min-h-11 items-center font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
        >
          Lanjut atur Acara →
        </Link>
        <Link
          href={`/dashboard/${invitationId}/theme`}
          className="inline-flex min-h-11 items-center font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
        >
          Atur Tema &amp; Tampilan →
        </Link>
      </nav>
    </div>
  );
}
