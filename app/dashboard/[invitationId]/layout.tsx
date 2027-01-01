import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import { createServerClient } from "@/lib/supabase/server";
import { InvitationWorkspaceShell } from "./workspace-shell";

interface WorkspaceInvitationRow {
  id: string;
  owner_id: string;
  slug: string;
  status: string;
  groom_nickname: string;
  bride_nickname: string;
  activated_at: string | null;
  deleted_at: string | null;
}

export default async function InvitationDashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const { role, user } = await requireMembership(invitationId);

  const supabase = await createServerClient();
  const [invitationResult, wishesResult, eventsResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, owner_id, slug, status, groom_nickname, bride_nickname, activated_at, deleted_at")
      .eq("id", invitationId)
      .maybeSingle(),
    supabase
      .from("wishes")
      .select("id", { count: "exact", head: true })
      .eq("invitation_id", invitationId)
      .eq("status", "pending"),
    supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("invitation_id", invitationId)
      .eq("is_active", true),
  ]);

  const invitation = invitationResult.data as WorkspaceInvitationRow | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  return (
    <InvitationWorkspaceShell
      invitationId={invitationId}
      role={role}
      actualOwner={invitation.owner_id === user.id}
      context={{
        couple: `${invitation.groom_nickname} & ${invitation.bride_nickname}`,
        slug: invitation.slug,
        status: invitation.status,
        activated: invitation.activated_at !== null,
        pendingWishes: wishesResult.count ?? 0,
        activeEventsCount: eventsResult.count ?? 0,
      }}
    >
      {children}
    </InvitationWorkspaceShell>
  );
}
