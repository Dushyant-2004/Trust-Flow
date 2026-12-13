import { notFound } from "next/navigation";
import { InvitationActions } from "@/components/invitations/invitation-actions";
import { InvitationDetailView } from "@/components/invitations/invitation-detail-view";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { getInvitationForParticipant } from "@/lib/server/invitations";

export const metadata = {
  title: "Invitation details",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

export default async function FreelancerInvitationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireVerifiedSession("freelancer");
  const { id } = await params;
  const invitation = await getInvitationForParticipant(session.email, id);
  if (!invitation) notFound();

  return (
    <DashboardShell
      description="Review the project and respond to the client"
      title="Invitation details"
      variant="freelancer"
    >
      <InvitationDetailView
        actions={
          <InvitationActions
            invitationId={invitation.id}
            role="freelancer"
            status={invitation.status}
          />
        }
        invitation={invitation}
        role="freelancer"
      />
    </DashboardShell>
  );
}
