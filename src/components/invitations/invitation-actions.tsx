"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ban, Check, Loader2, X } from "lucide-react";
import type { InvitationAction, InvitationStatus } from "@/lib/invitation";
import { updateInvitation } from "@/lib/invitation-client";
import { cn } from "@/lib/utils";

const successMessages: Record<InvitationAction, string> = {
  accept: "Invitation accepted. The client can now create the escrow.",
  reject: "Invitation rejected.",
  cancel: "Invitation cancelled.",
};

export function InvitationActions({
  invitationId,
  role,
  status,
}: {
  invitationId: string;
  role: "client" | "freelancer";
  status: InvitationStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<InvitationAction | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const run = async (action: InvitationAction) => {
    setBusy(action);
    setMessage("");
    setError("");
    try {
      const result = await updateInvitation(invitationId, action);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessage(successMessages[action]);
      router.refresh();
    } catch {
      setError("The invitation could not be updated. Try again.");
    } finally {
      setBusy(null);
    }
  };

  if (status !== "pending" && !message && !error) return null;

  return (
    <div
      aria-busy={Boolean(busy) || undefined}
      className="rounded-2xl border border-tf-ink/10 bg-tf-ink/[0.03] p-4"
    >
      {status === "pending" && (
        <div className="flex flex-wrap items-center gap-2.5">
          {role === "freelancer" ? (
            <>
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
                Accept invitation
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
            </>
          ) : (
            <button
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-rose-300/30 px-4 text-sm font-semibold text-rose-200 transition hover:border-rose-300/60 hover:bg-rose-300/[0.06] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={Boolean(busy)}
              onClick={() => void run("cancel")}
              type="button"
            >
              {busy === "cancel" ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Ban aria-hidden="true" className="size-4" />
              )}
              Cancel invitation
            </button>
          )}
          <p className="text-xs leading-5 text-tf-muted">
            {role === "freelancer"
              ? "Accepting only records the agreement. No funds move until an escrow is created and funded."
              : "You can cancel while the invitation is still pending."}
          </p>
        </div>
      )}

      {message && (
        <p
          className={cn(
            "rounded-xl border border-emerald-300/25 bg-emerald-300/[0.08] p-3 text-sm leading-6 text-emerald-200",
            status === "pending" && "mt-3",
          )}
          role="status"
        >
          {message}
        </p>
      )}
      {error && (
        <p
          className={cn(
            "rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm leading-6 text-rose-200",
            status === "pending" && "mt-3",
          )}
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}
