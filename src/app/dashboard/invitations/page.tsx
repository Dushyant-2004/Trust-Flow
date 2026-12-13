import { InvitationList } from "@/components/invitations/invitation-list";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listClientInvitations } from "@/lib/server/invitations";

export const metadata = {
  title: "My invitations",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

export default async function ClientInvitationsPage() {
  const session = await requireVerifiedSession("client");
  const invitations = await listClientInvitations(session.email);

  return (
    <DashboardShell
      description="Invitations you sent, with their current status"
      title="My Invitations"
    >
      <InvitationList invitations={invitations} role="client" />
    </DashboardShell>
  );
}
