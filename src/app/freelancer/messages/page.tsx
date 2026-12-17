import {
  ConversationEmpty,
  ConversationList,
  ConversationPlaceholder,
} from "@/components/messaging/conversation-list";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listConversations } from "@/lib/server/messaging";

export const metadata = {
  title: "Messages",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

export default async function FreelancerMessagesPage() {
  const session = await requireVerifiedSession("freelancer");
  const conversations = await listConversations(session.email, "freelancer");

  return (
    <DashboardShell
      description="Private conversations with clients and deal negotiation"
      title="Messages"
      variant="freelancer"
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="surface-card rounded-2xl p-3">
          <h2 className="mb-3 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
            Conversations
          </h2>
          {conversations.length === 0 ? (
            <ConversationEmpty role="freelancer" />
          ) : (
            <ConversationList conversations={conversations} role="freelancer" />
          )}
        </div>
        <ConversationPlaceholder />
      </div>
    </DashboardShell>
  );
}
