import Link from "next/link";
import { Inbox, MessageSquare } from "lucide-react";
import { DealStatusBadge } from "@/components/messaging/status-badge";
import { ProfileAvatar } from "@/components/profile/avatar";
import {
  formatDealDate,
  partitionConversations,
  type ConversationSummary,
} from "@/lib/messaging";
import { cn } from "@/lib/utils";

export const messagesBasePath = {
  client: "/dashboard/messages",
  freelancer: "/freelancer/messages",
} as const;

export function ConversationList({
  conversations,
  role,
  activeId,
}: {
  conversations: ConversationSummary[];
  role: "client" | "freelancer";
  activeId?: string;
}) {
  if (conversations.length === 0) {
    return <ConversationEmpty role={role} />;
  }

  const { active: current, history } = partitionConversations(conversations);

  const renderItems = (items: ConversationSummary[]) =>
    items.map((conversation) => {
      const active = conversation.id === activeId;
      return (
        <Link
          aria-current={active ? "page" : undefined}
          className={cn(
            "block rounded-xl border p-3.5 transition",
            active
              ? "border-tf-accent/45 bg-tf-accent/12"
              : "border-tf-ink/10 bg-tf-ink/[0.03] hover:border-tf-ink/25",
          )}
          href={`${messagesBasePath[role]}/${conversation.id}`}
          key={conversation.id}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <ProfileAvatar
                className="size-9 rounded-xl text-xs"
                name={conversation.peerLabel}
                src={conversation.peerAvatarUrl}
              />
              <p className="min-w-0 truncate text-sm font-semibold text-tf-ink">
                {conversation.peerLabel}
              </p>
            </div>
            {conversation.unread > 0 && (
              <span className="shrink-0 rounded-full bg-tf-accent px-2 py-0.5 text-[10px] font-bold text-white">
                {conversation.unread > 99 ? "99+" : conversation.unread}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs font-medium text-tf-ink/70">
            {conversation.title}
          </p>
          <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-tf-muted">
            {conversation.lastMessageRole === role ? "You: " : ""}
            {conversation.lastMessagePreview}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.1em] text-tf-muted">
            <span>{formatDealDate(conversation.lastMessageAt)}</span>
            {conversation.dealStatus && (
              <DealStatusBadge status={conversation.dealStatus} />
            )}
          </div>
        </Link>
      );
    });

  return (
    <div className="space-y-4">
      {current.length > 0 ? (
        <nav aria-label="Conversations" className="space-y-2">
          {renderItems(current)}
        </nav>
      ) : (
        <p className="px-1 py-2 text-sm text-tf-muted">
          No active conversations.
        </p>
      )}
      {history.length > 0 && (
        <div className="border-t border-tf-ink/10 pt-4">
          <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
            Chat History
          </h3>
          <nav aria-label="Chat history" className="space-y-2">
            {renderItems(history)}
          </nav>
        </div>
      )}
    </div>
  );
}

export function ConversationEmpty({ role }: { role: "client" | "freelancer" }) {
  return (
    <div className="surface-card rounded-2xl p-6 text-center">
      <Inbox aria-hidden="true" className="mx-auto size-7 text-tf-muted" />
      <p className="mt-2 text-sm font-semibold text-tf-ink">
        {role === "client" ? "No conversations yet" : "No chats yet"}
      </p>
      <p className="mt-1 text-xs leading-5 text-tf-muted">
        {role === "client"
          ? "Invite a freelancer to chat from the directory. Once they accept, the conversation opens here."
          : "When you accept a chat request, the conversation appears here."}
      </p>
    </div>
  );
}

export function ConversationPlaceholder() {
  return (
    <div className="surface-card flex h-full min-h-64 flex-col items-center justify-center rounded-2xl p-8 text-center">
      <MessageSquare aria-hidden="true" className="size-8 text-tf-muted" />
      <p className="mt-3 text-base font-semibold text-tf-ink">
        Select a conversation
      </p>
      <p className="mt-1 max-w-[38ch] text-sm leading-6 text-tf-muted">
        Pick a chat on the left to read messages, negotiate the deal and create
        the escrow once both sides agree.
      </p>
    </div>
  );
}
