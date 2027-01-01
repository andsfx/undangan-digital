import { notFound } from "next/navigation";
import { requireUser } from "@/lib/dashboard/guard";
import { createServerClient } from "@/lib/supabase/server";
import { WhatsappPilot } from "./whatsapp-pilot";

export default async function WhatsappPage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const user = await requireUser(`/dashboard/${invitationId}/whatsapp`);
  const supabase = await createServerClient();
  // Peran owner sintetis dari membership/admin tidak memberi akses pilot.
  const { data, error } = await supabase
    .from("invitations")
    .select("id")
    .eq("id", invitationId)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error || !data) notFound();
  return <WhatsappPilot invitationId={invitationId} />;
}
