import { notFound } from "next/navigation";
import { InviteForm } from "@/components/invitations/invite-form";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { getPublicFreelancerProfile } from "@/lib/server/freelancer-profiles";

export const metadata = {
  title: "Invite freelancer",
};

// The page reads the session cookie and the freelancer profile.
export const instant = false;

export default async function InviteFreelancerPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  await requireVerifiedSession("client");
  const { username } = await params;
  const freelancer = await getPublicFreelancerProfile(username);
  if (!freelancer) notFound();

  return (
    <DashboardShell
      description="Propose a budget, deadline and milestones to this freelancer"
      title={`Invite @${freelancer.username}`}
    >
      <InviteForm
        freelancerTitle={freelancer.title}
        freelancerUsername={freelancer.username}
      />
    </DashboardShell>
  );
}
