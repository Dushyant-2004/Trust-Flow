import {
  ConversationEmpty,
  ConversationList,
  ConversationPlaceholder,
} from "@/components/messaging/conversation-list";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listConversations, listFreelancerRequests } from "@/lib/server/messaging";

export const metadata = {
  title: "Messages",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

export default async function FreelancerMessagesPage() {
  const session = await requireVerifiedSession("freelancer");
  const [conversations, requests] = await Promise.all([
    listConversations(session.email, "freelancer"),
    listFreelancerRequests(session.email),
  ]);
  const pending = requests.filter((request) => request.status === "pending").length;

  return (
    <DashboardShell
      description="Private conversations with clients and deal negotiation"
      title="Messages"
      variant="freelancer"
    >
      <div className="space-y-5">
        {pending > 0 && (
          <p className="rounded-xl border border-amber-300/25 bg-amber-300/[0.08] p-3 text-sm leading-6 text-amber-200" role="status">
            You have {pending} pending chat request{pending === 1 ? "" : "s"} waiting
            for a response.
          </p>
        )}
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
      </div>
    </DashboardShell>
  );
}
