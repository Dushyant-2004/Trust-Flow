import Link from "next/link";
import { ArrowRight, CheckCircle2, Inbox } from "lucide-react";
import { ChatRequestStatusBadge } from "@/components/messaging/status-badge";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { formatDealDate, type ChatRequestSummary } from "@/lib/messaging";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listClientRequests } from "@/lib/server/messaging";

export const metadata = {
  title: "Chat requests",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

function RequestCard({ request }: { request: ChatRequestSummary }) {
  return (
    <li className="surface-card rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-tf-ink">
            {request.title}
          </p>
          <p className="mt-0.5 text-xs text-tf-muted">
            To @{request.freelancerUsername} · {formatDealDate(request.updatedAt)}
          </p>
        </div>
        <ChatRequestStatusBadge status={request.status} />
      </div>
      {request.description && (
        <p className="mt-2 text-xs leading-6 text-tf-ink/75">
          {request.description}
        </p>
      )}
      <p className="mt-2 line-clamp-2 text-xs leading-5 text-tf-ink/70">
        {request.initialMessage}
      </p>
      {request.status === "accepted" && request.conversationId && (
        <Link
          className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300/25 bg-emerald-300/10 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-300/20"
          href={`/dashboard/messages/${request.conversationId}`}
        >
          Open conversation
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      )}
    </li>
  );
}

export default async function ClientRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const session = await requireVerifiedSession("client");
  const [requests, query] = await Promise.all([
    listClientRequests(session.email),
    searchParams,
  ]);
  const pending = requests.filter((request) => request.status === "pending");
  const history = requests.filter((request) => request.status !== "pending");

  return (
    <DashboardShell
      description="Requests you sent to freelancers to start a private conversation"
      title="Chat Requests"
    >
      <div className="space-y-7">
        {query.sent === "1" && (
          <p
            className="flex items-start gap-2 rounded-xl border border-emerald-300/25 bg-emerald-300/[0.08] p-3 text-sm leading-6 text-emerald-200"
            role="status"
          >
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Chat request sent. The freelancer must accept before messaging opens.
          </p>
        )}

        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
            Pending ({pending.length})
          </h2>
          {pending.length === 0 ? (
            <div className="surface-card rounded-2xl p-6 text-center">
              <Inbox aria-hidden="true" className="mx-auto size-7 text-tf-muted" />
              <p className="mt-2 text-sm font-semibold text-tf-ink">
                No pending chat requests
              </p>
              <p className="mt-1 text-xs leading-5 text-tf-muted">
                Invite a freelancer to chat from the directory. Requests you send
                appear here until they respond.
              </p>
            </div>
          ) : (
            <ul className="grid gap-4 xl:grid-cols-2">
              {pending.map((request) => (
                <RequestCard key={request.id} request={request} />
              ))}
            </ul>
          )}
        </section>

        {history.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
              History
            </h2>
            <ul className="grid gap-4 xl:grid-cols-2">
              {history.map((request) => (
                <RequestCard key={request.id} request={request} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
