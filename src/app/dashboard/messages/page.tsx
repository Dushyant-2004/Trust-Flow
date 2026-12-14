import { CheckCircle2 } from "lucide-react";
import {
  ConversationEmpty,
  ConversationList,
  ConversationPlaceholder,
} from "@/components/messaging/conversation-list";
import { SentRequestList } from "@/components/messaging/sent-request-list";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listClientRequests, listConversations } from "@/lib/server/messaging";

export const metadata = {
  title: "Messages",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

export default async function ClientMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const session = await requireVerifiedSession("client");
  const [conversations, requests, query] = await Promise.all([
    listConversations(session.email, "client"),
    listClientRequests(session.email),
    searchParams,
  ]);

  return (
    <DashboardShell
      description="Private conversations, deal negotiation and escrow hand-off"
      title="Messages"
    >
      <div className="space-y-5">
        {query.sent === "1" && (
          <p
            className="flex items-start gap-2 rounded-xl border border-emerald-300/25 bg-emerald-300/[0.08] p-3 text-sm leading-6 text-emerald-200"
            role="status"
          >
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Chat request sent. The freelancer must accept before messaging opens.
          </p>
        )}
        <SentRequestList requests={requests} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <div className="surface-card rounded-2xl p-3">
            <h2 className="mb-3 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
              Conversations
            </h2>
            {conversations.length === 0 ? (
              <ConversationEmpty role="client" />
            ) : (
              <ConversationList conversations={conversations} role="client" />
            )}
          </div>
          <ConversationPlaceholder />
        </div>
      </div>
    </DashboardShell>
  );
}
