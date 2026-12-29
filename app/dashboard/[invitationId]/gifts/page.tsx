import { requireMembership } from "@/lib/dashboard/guard";
import { createServerClient } from "@/lib/supabase/server";
import { isInvitationQrisPath } from "@/lib/invitation/qris";
import { type GiftRecord, GiftsManager } from "./gifts-manager";

const GIFT_FIELDS =
  "id, kind, provider, account_number, account_name, address, qris_path, sort_order";
const MEDIA_BUCKET = "invitation-media";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export default async function GiftsPage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const { role } = await requireMembership(invitationId);

  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("gifts")
    .select(GIFT_FIELDS)
    .eq("invitation_id", invitationId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  const rows = (data ?? []) as GiftRecord[];
  const paths = [...new Set(rows.flatMap((row) =>
    isInvitationQrisPath(row.qris_path, invitationId) ? [row.qris_path] : [],
  ))];

  const qrisUrls: Record<string, string> = {};
  if (paths.length > 0) {
    const { data: signed, error: signingError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
    if (signingError) console.warn("[dashboard] gagal membuat signed URL QRIS:", signingError.message);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) qrisUrls[item.path] = item.signedUrl;
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          Gagal memuat hadiah. Coba muat ulang halaman.
        </p>
      ) : null}
      <GiftsManager
        invitationId={invitationId}
        canEdit={role !== "viewer"}
        gifts={rows.map((row) => ({
          ...row,
          qris_url: row.qris_path ? (qrisUrls[row.qris_path] ?? null) : null,
        }))}
      />
    </div>
  );
}
