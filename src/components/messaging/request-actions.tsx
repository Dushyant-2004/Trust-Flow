"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import type { ChatRequestAction } from "@/lib/messaging";
import { respondToChatRequest } from "@/lib/messaging-client";

export function ChatRequestActions({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<ChatRequestAction | null>(null);
  const [error, setError] = useState("");

  const run = async (action: ChatRequestAction) => {
    setBusy(action);
    setError("");
    try {
      const result = await respondToChatRequest(requestId, action);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (result.conversationId) {
        router.push(`/freelancer/messages/${result.conversationId}`);
        return;
      }
      router.refresh();
    } catch {
      setError("The request could not be updated. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div aria-busy={Boolean(busy) || undefined} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={Boolean(busy)}
          onClick={() => void run("accept")}
          type="button"
        >
          {busy === "accept" ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Check aria-hidden="true" className="size-4" />
          )}
          Accept &amp; open chat
        </button>
        <button
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-rose-300/30 px-4 text-sm font-semibold text-rose-200 transition hover:border-rose-300/60 hover:bg-rose-300/[0.06] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={Boolean(busy)}
          onClick={() => void run("reject")}
          type="button"
        >
          {busy === "reject" ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <X aria-hidden="true" className="size-4" />
          )}
          Reject
        </button>
      </div>
      {error && (
        <p className="text-xs leading-5 text-rose-300" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
