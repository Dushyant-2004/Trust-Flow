import { InvitationList } from "@/components/invitations/invitation-list";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listFreelancerInvitations } from "@/lib/server/invitations";

export const metadata = {
  title: "Invitations",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

export default async function FreelancerInvitationsPage() {
  const session = await requireVerifiedSession("freelancer");
  const invitations = await listFreelancerInvitations(session.email);

  return (
    <DashboardShell
      description="Projects clients invited you to review"
      title="Invitations"
      variant="freelancer"
    >
      <InvitationList invitations={invitations} role="freelancer" />
    </DashboardShell>
  );
}
