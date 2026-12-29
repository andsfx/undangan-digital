import { requireMembership } from "@/lib/dashboard/guard";
import { createServerClient } from "@/lib/supabase/server";
import { type MediaRecord, MediaManager } from "./media-manager";

const MEDIA_FIELDS = "id, kind, storage_path, caption, width, height, sort_order";
const MEDIA_BUCKET = "invitation-media";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export default async function MediaPage({
  params,
  searchParams,
}: {
  params: Promise<{ invitationId: string }>;
  searchParams: Promise<{ kind?: string | string[] }>;
}) {
  const { invitationId } = await params;
  const { kind } = await searchParams;
  const { role } = await requireMembership(invitationId);

  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("media")
    .select(MEDIA_FIELDS)
    .eq("invitation_id", invitationId)
    .in("kind", ["gallery", "couple", "story"])
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  const rows = (data ?? []) as MediaRecord[];
  const paths = [...new Set(rows.map((row) => row.storage_path))];

  const urls: Record<string, string> = {};
  let signFailed = false;
  if (paths.length > 0) {
    const { data: signed, error: signError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);

    if (signError) {
      signFailed = true;
    } else {
      for (const item of signed ?? []) {
        if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
      }
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          Gagal memuat media. Coba muat ulang halaman.
        </p>
      ) : null}
      {signFailed ? (
        <p role="alert" className="rounded-[10px] border border-[rgba(184,150,90,0.55)] bg-[var(--bp-gold-soft)] px-3 py-2 text-sm text-[var(--bp-ink)]">
          Pratinjau tidak bisa dimuat karena tautan media gagal dibuat. Daftar & unggahan tetap
          bisa dipakai.
        </p>
      ) : null}
      <MediaManager
        invitationId={invitationId}
        canEdit={role !== "viewer"}
        items={rows.map((row) => ({ ...row, url: urls[row.storage_path] ?? null }))}
        initialKindFilter={kind}
      />
    </div>
  );
}
