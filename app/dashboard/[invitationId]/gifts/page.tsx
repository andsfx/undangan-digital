import { requireMembership } from "@/lib/dashboard/guard";
import { createServerClient } from "@/lib/supabase/server";
import { type GiftRecord, GiftsManager } from "./gifts-manager";

const GIFT_FIELDS = "id, kind, provider, account_number, account_name, address, sort_order";

export default async function GiftsPage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  await requireMembership(invitationId);

  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("gifts")
    .select(GIFT_FIELDS)
    .eq("invitation_id", invitationId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Gagal memuat hadiah. Coba muat ulang halaman.
        </p>
      ) : null}
      <GiftsManager invitationId={invitationId} gifts={(data ?? []) as GiftRecord[]} />
    </div>
  );
}
