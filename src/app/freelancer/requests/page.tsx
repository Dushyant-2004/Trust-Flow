import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { ChatRequestsSeen } from "@/components/messaging/chat-requests-seen";
import { ChatRequestActions } from "@/components/messaging/request-actions";
import { ChatRequestStatusBadge } from "@/components/messaging/status-badge";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ProfileAvatar } from "@/components/profile/avatar";
import { clientProfileHref } from "@/lib/client-profile";
import { formatDealDate } from "@/lib/messaging";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listFreelancerRequests } from "@/lib/server/messaging";

export const metadata = {
  title: "Chat requests",
};

// The page reads the session cookie and queries Mongo.
export const instant = false;

export default async function FreelancerRequestsPage() {
  const session = await requireVerifiedSession("freelancer");
  const requests = await listFreelancerRequests(session.email);
  const pending = requests.filter((request) => request.status === "pending");
  const history = requests.filter((request) => request.status !== "pending");

  return (
    <DashboardShell
      description="Clients who want to start a private conversation about a project"
      title="Chat Requests"
      variant="freelancer"
    >
      <ChatRequestsSeen />
      <div className="space-y-7">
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
                New client requests appear here. Your public profile must be
                published for clients to find you.
              </p>
            </div>
          ) : (
            <ul className="grid gap-4 xl:grid-cols-2">
              {pending.map((request) => (
                <li className="surface-card rounded-2xl p-4 sm:p-5" key={request.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProfileAvatar
                        className="size-9 rounded-xl text-xs"
                        name={request.clientName || request.clientUsername}
                        src={request.clientAvatarUrl}
                      />
                      <div className="min-w-0">
                        {request.clientUsername ? (
                          <Link
                            className="block truncate text-sm font-semibold text-tf-ink underline-offset-2 hover:underline"
                            href={clientProfileHref(request.clientUsername)}
                          >
                            {request.clientName || `@${request.clientUsername}`}
                          </Link>
                        ) : (
                          <p className="truncate text-sm font-semibold text-tf-ink">
                            {request.clientName || "Client"}
                          </p>
                        )}
                        <p className="text-xs uppercase tracking-[0.12em] text-tf-muted">
                          {formatDealDate(request.createdAt)}
                        </p>
                      </div>
                    </div>
                    <ChatRequestStatusBadge status={request.status} />
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-tf-ink">
                    {request.title}
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-tf-ink/75">
                    {request.description}
                  </p>
                  <blockquote className="mt-3 rounded-xl border-l-2 border-tf-accent/50 bg-tf-ink/[0.04] px-3 py-2 text-xs leading-6 text-tf-ink/80">
                    {request.initialMessage}
                  </blockquote>
                  <div className="mt-4">
                    <ChatRequestActions requestId={request.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {history.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
              History
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {history.map((request) => (
                <li className="surface-card rounded-xl p-4" key={request.id}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-tf-ink">
                        {request.title}
                      </p>
                      <p className="mt-0.5 text-xs text-tf-muted">
                        {formatDealDate(request.updatedAt)}
                      </p>
                    </div>
                    <ChatRequestStatusBadge status={request.status} />
                  </div>
                  {request.status === "accepted" && request.conversationId && (
                    <Link
                      className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-tf-ink/15 px-3 text-xs font-medium text-tf-ink transition hover:border-tf-ink/40"
                      href={`/freelancer/messages/${request.conversationId}`}
                    >
                      Open conversation
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
