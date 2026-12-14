import { notFound } from "next/navigation";
import { ConversationList } from "@/components/messaging/conversation-list";
import { ConversationRoom } from "@/components/messaging/conversation-room";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import {
  getConversationForParticipant,
  listConversations,
  listMessages,
} from "@/lib/server/messaging";

export const metadata = {
  title: "Conversation",
};

export const instant = false;

export default async function FreelancerConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireVerifiedSession("freelancer");
  const { id } = await params;
  const conversation = await getConversationForParticipant(session.email, id);
  if (!conversation) notFound();

  const [thread, conversations] = await Promise.all([
    listMessages({ email: session.email, id }),
    listConversations(session.email, "freelancer"),
  ]);
  if (!thread.ok) notFound();

  return (
    <DashboardShell
      description="Negotiate the deal privately and confirm the final terms"
      title="Conversation"
      variant="freelancer"
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div className="surface-card rounded-2xl p-3">
          <h2 className="mb-3 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
            Conversations
          </h2>
          <ConversationList
            activeId={id}
            conversations={conversations}
            role="freelancer"
          />
        </div>
        <ConversationRoom
          clientWallet={conversation.clientWallet}
          conversationId={conversation.summary.id}
          freelancerWallet={conversation.freelancerWallet}
          initialDeal={conversation.deal}
          initialHasMore={thread.hasMore}
          initialMessages={thread.messages}
          peerLabel={conversation.summary.peerLabel}
          peerAvatarUrl={conversation.summary.peerAvatarUrl}
          peerUsername={conversation.summary.peerUsername}
          projectTitle={conversation.summary.title}
          role="freelancer"
        />
      </div>
    </DashboardShell>
  );
}
