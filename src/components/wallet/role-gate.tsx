"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAccount, useDisconnect, useSignMessage } from "wagmi";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  LogOut,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  fetchClaimedRole,
  isTrustflowRole,
  requestRoleChallenge,
  submitRoleClaim,
} from "@/lib/web3/role-claims";
import {
  type TrustflowRole,
} from "@/lib/web3/use-trustflow-role";
import { getWalletErrorMessage, shortenAddress } from "@/lib/web3/wallet-utils";

export type RoleGateStatus = "checking" | "unclaimed" | "conflict" | "allowed";

/**
 * Locks each wallet to one dashboard role. The role is still only a view
 * preference — on-chain permissions always come from the escrow record — but a
 * wallet registered as a client cannot also open the freelancer dashboard.
 */
export function useRoleGate(role: TrustflowRole | undefined) {
  const account = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { disconnectAsync } = useDisconnect();
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [claimedNow, setClaimedNow] = useState<TrustflowRole | null>(null);

  const address = account.address;
  const query = useQuery({
    queryKey: ["trustflow-role-claim", address?.toLowerCase()],
    enabled: Boolean(address),
    retry: 1,
    staleTime: 60_000,
    queryFn: () => fetchClaimedRole(address as string),
  });

  const claimedRole = isTrustflowRole(query.data) ? query.data : null;

  let status: RoleGateStatus = "allowed";
  if (role && account.isConnected) {
    if (query.isPending) status = "checking";
    // Lookup failed (backend down). Do not block the app on infrastructure.
    else if (query.isError) status = "allowed";
    else if (claimedRole === null) status = "unclaimed";
    else if (claimedRole !== role) status = "conflict";
  }

  const claim = async () => {
    if (!address || !role || isClaiming) return;
    setIsClaiming(true);
    setClaimError("");
    try {
      const { nonce, message } = await requestRoleChallenge(address, role);

      let signature: `0x${string}`;
      try {
        signature = await signMessageAsync({ message });
      } catch (error) {
        setClaimError(getWalletErrorMessage(error));
        return;
      }

      const result = await submitRoleClaim({ address, role, nonce, signature });
      if (!result.ok) {
        setClaimError(result.message);
        if (result.role && result.role !== role) await query.refetch();
        return;
      }
      setClaimedNow(role);
      await query.refetch();
    } catch (error) {
      setClaimError(
        error instanceof Error && error.message
          ? error.message
          : "Wallet verification failed. Try again.",
      );
    } finally {
      setIsClaiming(false);
    }
  };

  const disconnect = async () => {
    try {
      await disconnectAsync();
    } catch {
      // The connect card still appears once wagmi clears the session.
    }
  };

  return {
    status,
    isBlocked:
      status === "unclaimed" || status === "conflict" || claimedNow !== null,
    currentRole: role,
    claimedRole,
    claimedNow,
    dismissClaimed: () => setClaimedNow(null),
    address,
    isClaiming,
    claimError,
    claim,
    disconnect,
  };
}

export type RoleGate = ReturnType<typeof useRoleGate>;

const roleLabel = (role: TrustflowRole) => (role === "client" ? "Client" : "Freelancer");

function RoleModal({
  open,
  onClose,
  labelledBy,
  describedBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  describedBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    // Native dialog gives focus handling, Escape and a real backdrop for free.
    dialog.showModal();
  }, []);

  if (!open) return null;

  return (
    <dialog
      aria-describedby={describedBy}
      aria-labelledby={labelledBy}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl border border-tf-ink/15 bg-tf-paper p-0 text-tf-ink shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      onClose={onClose}
      ref={ref}
    >
      <div className="p-7 text-center sm:p-9">{children}</div>
    </dialog>
  );
}

export function RoleGateView({ gate }: { gate: RoleGate }) {
  const currentRole = gate.currentRole;
  const conflictRole = gate.claimedRole;
  const [dialogDismissed, setDialogDismissed] = useState(false);

  if (!currentRole) return null;

  if (gate.claimedNow) {
    return (
      <ClaimSuccess
        address={gate.address}
        onContinue={gate.dismissClaimed}
        role={gate.claimedNow}
      />
    );
  }

  const isConflict =
    gate.status === "conflict" && conflictRole !== null && conflictRole !== currentRole;

  return (
    <>
      <div className="surface-card mx-auto max-w-2xl rounded-2xl p-7 text-center sm:p-10">
        <span
          className={`mx-auto flex size-14 items-center justify-center rounded-2xl border ${
            isConflict
              ? "border-amber-300/30 bg-amber-300/10 text-amber-200"
              : "border-tf-accent/40 bg-tf-accent/15 text-tf-accent-soft"
          }`}
        >
          {isConflict ? (
            <AlertTriangle aria-hidden="true" className="size-7" />
          ) : (
            <ShieldCheck aria-hidden="true" className="size-7" />
          )}
        </span>

        <h2 className="mt-6 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
          {isConflict
            ? `This wallet is a ${conflictRole} wallet`
            : `Verify this wallet as a ${roleLabel(currentRole).toLowerCase()}`}
        </h2>

        <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-tf-muted sm:text-lg sm:leading-8">
          {isConflict
            ? `${shortenAddress(gate.address ?? "")} is already registered as a ${conflictRole} on TRUSTFLOW. A ${conflictRole} wallet cannot connect to the ${currentRole} dashboard. Create or select a different account in MetaMask, then connect again.`
            : "TRUSTFLOW locks a wallet to one role so it cannot be used by both sides. Sign a free message to register this wallet. It costs no gas, sends no transaction, and cannot move funds."}
        </p>

        <p className="mt-5 break-all font-mono text-sm text-tf-ink/75 sm:text-base">
          {gate.address}
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          {!isConflict && (
            <button
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-tf-accent px-6 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-wait disabled:opacity-70"
              disabled={gate.isClaiming}
              onClick={() => void gate.claim()}
              type="button"
            >
              <ShieldCheck aria-hidden="true" className="size-5" />
              {gate.isClaiming ? "Waiting for signature…" : "Sign & verify wallet"}
            </button>
          )}

          <button
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 px-5 text-base font-semibold text-tf-ink transition hover:bg-tf-ink/[0.06]"
            onClick={() => void gate.disconnect()}
            type="button"
          >
            <LogOut aria-hidden="true" className="size-5" />
            Use a different wallet
          </button>
        </div>

        {gate.claimError && (
          <p className="mt-5 text-base leading-7 text-rose-200" role="alert">
            {gate.claimError}
          </p>
        )}

        {!isConflict && (
          <p className="mt-5 text-sm leading-6 text-tf-muted/85">
            New to MetaMask? Create a second account in the extension, then connect
            it here.
          </p>
        )}
      </div>

      {isConflict && !dialogDismissed && (
        <RoleModal
          describedBy="role-conflict-description"
          labelledBy="role-conflict-title"
          onClose={() => setDialogDismissed(true)}
          open
        >
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-300/10 text-amber-200">
            <AlertTriangle aria-hidden="true" className="size-6" />
          </span>
          <h2
            className="mt-4 text-xl font-semibold tracking-tight text-tf-ink sm:text-2xl"
            id="role-conflict-title"
          >
            This wallet is a {conflictRole} wallet
          </h2>
          <p
            className="mt-3 text-base leading-7 text-tf-muted"
            id="role-conflict-description"
          >
            It cannot be connected as a {currentRole}. Create or select a different
            account in MetaMask, then retry.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-tf-ink/12 bg-tf-ink/[0.06] px-3.5 py-2 font-mono text-sm text-tf-ink/80">
            <Wallet aria-hidden="true" className="size-4" />
            {shortenAddress(gate.address ?? "")}
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white transition hover:bg-tf-accent-soft"
              onClick={() => void gate.disconnect()}
              type="button"
            >
              <LogOut aria-hidden="true" className="size-5" />
              Use a different wallet
            </button>
          </div>
        </RoleModal>
      )}
    </>
  );
}

function ClaimSuccess({
  address,
  role,
  onContinue,
}: {
  address?: string;
  role: TrustflowRole;
  onContinue: () => void;
}) {
  const [open, setOpen] = useState(true);
  const label = roleLabel(role);
  const other = role === "client" ? "freelancer" : "client";

  return (
    <>
      <div className="surface-card mx-auto max-w-2xl rounded-2xl p-7 text-center sm:p-10">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-emerald-300/30 bg-emerald-300/10 text-emerald-200">
          <CheckCircle2 aria-hidden="true" className="size-7" />
        </span>
        <h2 className="mt-6 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
          {label} wallet connected
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-tf-muted sm:text-lg sm:leading-8">
          {shortenAddress(address ?? "")} is verified and locked to the{" "}
          {role} role. It cannot be used on the {other} dashboard.
        </p>
        <button
          className="mt-7 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-tf-accent px-6 text-base font-bold text-white transition hover:bg-tf-accent-soft"
          onClick={onContinue}
          type="button"
        >
          Continue to dashboard
          <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      </div>

      <RoleModal
        describedBy="role-success-description"
        labelledBy="role-success-title"
        onClose={() => setOpen(false)}
        open={open}
      >
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-emerald-300/30 bg-emerald-300/10 text-emerald-200">
          <CheckCircle2 aria-hidden="true" className="size-6" />
        </span>
        <h2
          className="mt-4 text-xl font-semibold tracking-tight text-tf-ink sm:text-2xl"
          id="role-success-title"
        >
          {label} wallet connected
        </h2>
        <p
          className="mt-3 text-base leading-7 text-tf-muted"
          id="role-success-description"
        >
          {shortenAddress(address ?? "")} is now verified. This wallet is locked to
          the {role} role and cannot be used as a {other}.
        </p>
        <button
          className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white transition hover:bg-tf-accent-soft"
          onClick={onContinue}
          type="button"
        >
          Continue to dashboard
          <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      </RoleModal>
    </>
  );
}
