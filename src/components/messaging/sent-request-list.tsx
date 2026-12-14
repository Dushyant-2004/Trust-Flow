import Link from "next/link";
import { MessageSquarePlus } from "lucide-react";
import { ChatRequestStatusBadge } from "@/components/messaging/status-badge";
import { formatDealDate, type ChatRequestSummary } from "@/lib/messaging";

/** Sent requests for the client: status, opening message, conversation link. */
export function SentRequestList({
  requests,
}: {
  requests: ChatRequestSummary[];
}) {
  if (requests.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
        <MessageSquarePlus aria-hidden="true" className="size-3.5" />
        Chat requests you sent
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {requests.map((request) => (
          <li
            className="surface-card rounded-xl p-4"
            key={request.id}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-tf-ink">
                  {request.title}
                </p>
                <p className="mt-0.5 text-xs text-tf-muted">
                  To @{request.freelancerUsername} ·{" "}
                  {formatDealDate(request.updatedAt)}
                </p>
              </div>
              <ChatRequestStatusBadge status={request.status} />
            </div>
            <p className="mt-2 line-clamp-2 text-xs leading-5 text-tf-ink/70">
              {request.initialMessage}
            </p>
            {request.status === "accepted" && request.conversationId && (
              <Link
                className="mt-3 inline-flex h-9 items-center rounded-lg border border-emerald-300/25 bg-emerald-300/10 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-300/20"
                href={`/dashboard/messages/${request.conversationId}`}
              >
                Open conversation
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
