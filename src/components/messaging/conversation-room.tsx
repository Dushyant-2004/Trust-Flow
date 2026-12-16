"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2, Send, ShieldAlert } from "lucide-react";
import { DealPanel } from "@/components/messaging/deal-panel";
import { DealStatusBadge } from "@/components/messaging/status-badge";
import { ProfileAvatar } from "@/components/profile/avatar";
import { clientProfileHref } from "@/lib/client-profile";
import {
  MAX_MESSAGE_LENGTH,
  formatDealDate,
  type ChatMessage,
  type DealState,
  type Role,
} from "@/lib/messaging";
import { fetchMessages, postMessage } from "@/lib/messaging-client";
import { cn } from "@/lib/utils";

export function ConversationRoom({
  conversationId,
  role,
  projectTitle,
  peerLabel,
  peerUsername,
  peerAvatarUrl,
  initialMessages,
  initialDeal,
  initialHasMore,
  clientWallet,
  freelancerWallet,
}: {
  conversationId: string;
  role: Role;
  projectTitle: string;
  peerLabel: string;
  peerUsername: string;
  peerAvatarUrl: string;
  initialMessages: ChatMessage[];
  initialDeal: DealState | null;
  initialHasMore: boolean;
  clientWallet: string;
  freelancerWallet: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [deal, setDeal] = useState<DealState | null>(initialDeal);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastRenderedId = useRef<string | undefined>(undefined);
  const cursorRef = useRef<string | undefined>(
    initialMessages.length > 0
      ? initialMessages[initialMessages.length - 1].createdAt
      : undefined,
  );

  const merge = (incoming: ChatMessage[]) => {
    if (incoming.length === 0) return;
    setMessages((current) => {
      const seen = new Set(current.map((message) => message.id));
      const next = [...current, ...incoming.filter((message) => !seen.has(message.id))];
      next.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const last = next[next.length - 1];
      if (last) cursorRef.current = last.createdAt;
      return next;
    });
  };

  // Poll for new messages without refreshing; this also marks them read.
  useEffect(() => {
    let stopped = false;
    let busy = false;

    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await fetchMessages(conversationId, {
          after: cursorRef.current,
        });
        if (!stopped && result) {
          merge(result.messages);
          setDeal(result.deal);
        }
      } catch {
        // A transient poll failure must not break the thread.
      } finally {
        busy = false;
      }
    };

    void tick();
    const timer = window.setInterval(() => void tick(), 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [conversationId]);

  // Scroll to the newest message, but not when older history is prepended.
  useEffect(() => {
    const last = messages[messages.length - 1]?.id;
    if (last && last !== lastRenderedId.current) {
      lastRenderedId.current = last;
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages]);

  const loadEarlier = async () => {
    const oldest = messages[0]?.createdAt;
    if (!oldest || loadingEarlier) return;
    setLoadingEarlier(true);
    try {
      const result = await fetchMessages(conversationId, { before: oldest });
      if (result) {
        merge(result.messages);
        setHasMore(result.hasMore);
      }
    } catch {
      setError("Earlier messages could not be loaded. Try again.");
    } finally {
      setLoadingEarlier(false);
    }
  };

  const send = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await postMessage(conversationId, body);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (result.message) merge([result.message]);
      setText("");
    } catch {
      setError("The message could not be sent. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="surface-card flex min-h-[70vh] flex-col overflow-hidden rounded-2xl">
        <header className="border-b border-tf-ink/10 bg-[linear-gradient(135deg,rgba(108,92,246,0.18),rgba(118,75,162,0.12))] px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <ProfileAvatar
                className="size-9 rounded-xl text-xs"
                name={peerLabel}
                src={peerAvatarUrl}
              />
              <div className="min-w-0">
                {peerUsername ? (
                  <Link
                    className="truncate text-sm font-semibold text-tf-ink underline-offset-2 hover:underline"
                    href={
                      role === "freelancer"
                        ? clientProfileHref(peerUsername)
                        : `/dashboard/freelancers/${encodeURIComponent(peerUsername)}`
                    }
                  >
                    {peerLabel}
                  </Link>
                ) : (
                  <p className="truncate text-sm font-semibold text-tf-ink">
                    {peerLabel}
                  </p>
                )}
                <p className="mt-0.5 truncate text-xs text-tf-muted">{projectTitle}</p>
              </div>
            </div>
            {deal && <DealStatusBadge status={deal.status} />}
          </div>
        </header>

        <div
          aria-live="polite"
          className="flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-4"
        >
          {hasMore && (
            <div className="flex justify-center pb-1">
              <button
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-tf-ink/15 px-3 text-[11px] font-medium text-tf-muted transition hover:border-tf-ink/40 hover:text-tf-ink disabled:opacity-50"
                disabled={loadingEarlier}
                onClick={() => void loadEarlier()}
                type="button"
              >
                {loadingEarlier && (
                  <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                )}
                Load earlier messages
              </button>
            </div>
          )}
          {messages.length === 0 && (
            <p className="py-10 text-center text-xs text-tf-muted">
              No messages yet. Say hello to get started.
            </p>
          )}
          {messages.map((message) => {
            if (message.kind === "system") {
              const legacyEscrowId = message.body.match(
                /^Escrow #([1-9]\d*) verified and linked to this agreement$/,
              )?.[1];
              const escrowId = message.escrowId ?? legacyEscrowId;
              return (
                <div className="flex justify-center" key={message.id}>
                  <p className="inline-flex max-w-[85%] items-center gap-1.5 rounded-full border border-tf-ink/10 bg-tf-ink/[0.05] px-3 py-1 text-center text-[10px] leading-4 text-tf-muted">
                    <ShieldAlert aria-hidden="true" className="size-3 shrink-0" />
                    {message.body} · {formatDealDate(message.createdAt)}
                    {escrowId && (
                      <Link
                        className="shrink-0 font-semibold text-tf-accent-soft underline-offset-2 hover:underline"
                        href={
                          role === "freelancer"
                            ? `/freelancer/active#escrow-${escrowId}`
                            : `/escrow/${escrowId}`
                        }
                      >
                        Tap to view
                      </Link>
                    )}
                  </p>
                </div>
              );
            }
            const own = message.role === role;
            return (
              <div
                className={cn("flex", own ? "justify-end" : "justify-start")}
                key={message.id}
              >
                <div
                  className={cn(
                    "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 sm:max-w-[75%]",
                    own
                      ? "rounded-br-md bg-tf-accent text-white"
                      : "rounded-bl-md border border-tf-ink/10 bg-tf-ink/[0.05] text-tf-ink",
                  )}
                >
                  <p className="whitespace-pre-line break-words">{message.body}</p>
                  <p
                    className={cn(
                      "mt-1 text-[10px]",
                      own ? "text-white/60" : "text-tf-muted",
                    )}
                  >
                    {formatDealDate(message.createdAt)}
                  </p>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <form
          className="border-t border-tf-ink/10 p-3 sm:p-4"
          onSubmit={(event) => void send(event)}
        >
          <div className="flex items-end gap-2">
            <label className="flex-1">
              <span className="sr-only">Message</span>
              <textarea
                className="min-h-11 w-full resize-y rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 py-2.5 text-sm leading-6 text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none"
                disabled={sending}
                maxLength={MAX_MESSAGE_LENGTH}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void send();
                  }
                }}
                placeholder="Write a message…"
                rows={1}
                value={text}
              />
            </label>
            <button
              aria-busy={sending || undefined}
              aria-label="Send message"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-tf-accent text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-60"
              disabled={sending || text.trim().length === 0}
              type="submit"
            >
              {sending ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Send aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-tf-muted">
            <span>Enter sends · Shift+Enter adds a line</span>
            <span>
              {text.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
          {error && (
            <p className="mt-2 text-xs text-rose-300" role="alert">
              {error}
            </p>
          )}
        </form>
      </section>

      <DealPanel
        clientWallet={clientWallet}
        conversationId={conversationId}
        deal={deal}
        freelancerWallet={freelancerWallet}
        onDeal={setDeal}
        role={role}
      />
    </div>
  );
}
