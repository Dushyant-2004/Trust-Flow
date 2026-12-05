"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { OnboardingFlow } from "@/components/auth/onboarding-flow";
import type { TrustflowRole } from "@/lib/web3/use-trustflow-role";

export type SignInDialogProps = {
  open: boolean;
  initialRole?: TrustflowRole;
  onClose: () => void;
};

/**
 * Landing-page modal. Native <dialog> gives focus trapping, Esc handling and a
 * backdrop for free. Closing is refused while a request is in flight so a
 * half-finished verification cannot be abandoned by accident.
 */
export function SignInDialog({ open, initialRole, onClose }: SignInDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      document.body.style.overflow = "hidden";
    } else if (!open && dialog.open) {
      dialog.close();
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const requestClose = () => {
    if (busyRef.current) return;
    onClose();
  };

  return (
    <dialog
      aria-labelledby="trustflow-auth-title"
      className="m-auto w-[calc(100%-1.5rem)] max-w-[30rem] rounded-2xl border border-tf-line bg-tf-paper p-0 text-tf-ink shadow-[0_30px_90px_rgba(0,0,0,0.55)] backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      ref={dialogRef}
    >
      {open && (
        <div className="relative max-h-[min(90svh,44rem)] overflow-y-auto p-5 sm:p-7">
          <button
            aria-label="Close sign in"
            className="absolute right-4 top-4 z-10 inline-flex size-8 items-center justify-center rounded-full border border-tf-line text-tf-muted transition hover:border-tf-ink/30 hover:text-tf-ink disabled:cursor-not-allowed disabled:opacity-40"
            disabled={busy}
            onClick={requestClose}
            type="button"
          >
            <X aria-hidden="true" className="size-4" />
          </button>

          <div className="mt-6">
            <OnboardingFlow
              initialRole={initialRole}
              onBusyChange={setBusy}
              onDone={onClose}
            />
          </div>
        </div>
      )}
    </dialog>
  );
}
