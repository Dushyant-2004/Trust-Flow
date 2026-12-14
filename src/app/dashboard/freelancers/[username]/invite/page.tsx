import { notFound } from "next/navigation";
import { ChatRequestForm } from "@/components/messaging/chat-request-form";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { getPublicFreelancerProfile } from "@/lib/server/freelancer-profiles";

export const metadata = {
  title: "Invite to chat",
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
      description="Start a private conversation about this project"
      title={`Invite @${freelancer.username} to chat`}
    >
      <ChatRequestForm
        freelancerTitle={freelancer.title}
        freelancerUsername={freelancer.username}
      />
    </DashboardShell>
  );
}
