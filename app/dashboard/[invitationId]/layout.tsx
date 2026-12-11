import { requireMembership } from "@/lib/dashboard/guard";
import { InvitationTabs } from "./nav-tabs";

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
    <div className="space-y-6">
      <InvitationTabs invitationId={invitationId} role={role} />
      {children}
    </div>
  );
}