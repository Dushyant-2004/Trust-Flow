"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { AuthSwitchCard } from "@/components/auth/auth-switch-card";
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
      className="m-auto max-h-[94svh] w-[calc(100%-1rem)] max-w-[1100px] overflow-y-auto rounded-[24px] border border-white/15 bg-[linear-gradient(135deg,#667eea_0%,#764ba2_100%)] p-2 text-tf-ink shadow-[0_30px_90px_rgba(0,0,0,0.55)] backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:w-[calc(100%-1.5rem)] sm:p-4"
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
        <div className="relative">
          <div className="mb-2 flex justify-end md:absolute md:right-3 md:top-3 md:z-30 md:mb-0">
            <button
              aria-label="Close sign in"
              className="inline-flex size-9 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#17172a] shadow-md backdrop-blur transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
              disabled={busy}
              onClick={requestClose}
              type="button"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>

          <AuthSwitchCard
            className="md:h-[min(700px,86svh)]"
            initialRole={initialRole}
            onBusyChange={setBusy}
            onDone={onClose}
          />
        </div>
      )}
    </dialog>
  );
}
