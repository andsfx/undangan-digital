import { requireMembership } from "@/lib/dashboard/guard";
import { InvitationWorkspaceShell } from "./workspace-shell";

export default async function InvitationDashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const { role } = await requireMembership(invitationId);

  return (
    <InvitationWorkspaceShell invitationId={invitationId} role={role}>
      {children}
    </InvitationWorkspaceShell>
  );
}