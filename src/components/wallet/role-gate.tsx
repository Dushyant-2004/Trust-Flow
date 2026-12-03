"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAccount, useDisconnect, useSignMessage } from "wagmi";
import {
  AlertTriangle,
  ArrowRight,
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
  setTrustflowRole,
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
    isBlocked: status === "unclaimed" || status === "conflict",
    currentRole: role,
    claimedRole,
    address,
    isClaiming,
    claimError,
    claim,
    disconnect,
  };
}

export type RoleGate = ReturnType<typeof useRoleGate>;

const roleLabel = (role: TrustflowRole) => (role === "client" ? "Client" : "Freelancer");

export function RoleGateView({ gate }: { gate: RoleGate }) {
  const router = useRouter();
  const currentRole = gate.currentRole;
  const conflictRole = gate.claimedRole;
  const [dialogDismissed, setDialogDismissed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    // Native dialog gives focus handling, Escape and a real backdrop for free.
    dialog.showModal();
  }, []);

  const openClaimedDashboard = () => {
    if (!conflictRole) return;
    setTrustflowRole(conflictRole);
    router.push(conflictRole === "client" ? "/dashboard" : "/freelancer");
  };

  if (!currentRole) return null;

  const isConflict = gate.status === "conflict" && conflictRole !== null && conflictRole !== currentRole;

  return (
    <>
      <div className="surface-card mx-auto max-w-xl rounded-2xl p-6 text-center sm:p-8">
        <span
          className={`mx-auto flex size-12 items-center justify-center rounded-2xl border ${
            isConflict
              ? "border-amber-300/30 bg-amber-300/10 text-amber-200"
              : "border-tf-accent/40 bg-tf-accent/15 text-tf-accent-soft"
          }`}
        >
          {isConflict ? (
            <AlertTriangle aria-hidden="true" className="size-6" />
          ) : (
            <ShieldCheck aria-hidden="true" className="size-6" />
          )}
        </span>

        <h2 className="mt-5 text-xl font-semibold tracking-tight text-tf-ink">
          {isConflict
            ? `This wallet is a ${conflictRole} wallet`
            : `Verify this wallet as a ${roleLabel(currentRole).toLowerCase()}`}
        </h2>

        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-tf-muted">
          {isConflict
            ? `${shortenAddress(gate.address ?? "")} is already registered as a ${conflictRole} on TRUSTFLOW. A ${conflictRole} wallet cannot be used on the ${currentRole} dashboard. Open the ${conflictRole} dashboard, or create a different wallet in MetaMask and connect again.`
            : "TRUSTFLOW locks a wallet to one role so it cannot be used by both sides. Sign a free message to register this wallet. It costs no gas, sends no transaction, and cannot move funds."}
        </p>

        <p className="mt-4 break-all font-mono text-xs text-tf-ink/70">
          {gate.address}
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {isConflict ? (
            <button
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-5 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
              onClick={openClaimedDashboard}
              type="button"
            >
              Open {conflictRole} dashboard
              <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          ) : (
            <button
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-5 text-sm font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-wait disabled:opacity-70"
              disabled={gate.isClaiming}
              onClick={() => void gate.claim()}
              type="button"
            >
              <ShieldCheck aria-hidden="true" className="size-4" />
              {gate.isClaiming ? "Waiting for signature…" : "Sign & verify wallet"}
            </button>
          )}

          <button
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 px-4 text-sm font-semibold text-tf-ink transition hover:bg-tf-ink/[0.06]"
            onClick={() => void gate.disconnect()}
            type="button"
          >
            <LogOut aria-hidden="true" className="size-4" />
            Use a different wallet
          </button>
        </div>

        {gate.claimError && (
          <p className="mt-4 text-sm leading-6 text-rose-200" role="alert">
            {gate.claimError}
          </p>
        )}

        {!isConflict && (
          <p className="mt-4 text-xs leading-5 text-tf-muted/80">
            New to MetaMask? Create a second account in the extension, then connect
            it here.
          </p>
        )}
      </div>

      {isConflict && !dialogDismissed && (
        <dialog
          aria-describedby="role-conflict-description"
          aria-labelledby="role-conflict-title"
          className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border border-tf-ink/15 bg-tf-paper p-0 text-tf-ink shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
          onClose={() => setDialogDismissed(true)}
          ref={dialogRef}
        >
          <div className="p-6 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-300/10 text-amber-200">
              <AlertTriangle aria-hidden="true" className="size-5" />
            </span>
            <h2
              className="mt-4 text-lg font-semibold tracking-tight text-tf-ink"
              id="role-conflict-title"
            >
              This wallet is a {conflictRole} wallet
            </h2>
            <p
              className="mt-2 text-sm leading-6 text-tf-muted"
              id="role-conflict-description"
            >
              It cannot be connected as a {currentRole}. Create or select a
              different account in MetaMask, then retry.
            </p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-tf-ink/12 bg-tf-ink/[0.06] px-3 py-1.5 font-mono text-xs text-tf-ink/80">
              <Wallet aria-hidden="true" className="size-3.5" />
              {shortenAddress(gate.address ?? "")}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
                onClick={openClaimedDashboard}
                type="button"
              >
                Open {conflictRole} dashboard
                <ArrowRight aria-hidden="true" className="size-4" />
              </button>
              <button
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-tf-ink/15 px-4 text-sm font-semibold text-tf-ink transition hover:bg-tf-ink/[0.06]"
                onClick={() => void gate.disconnect()}
                type="button"
              >
                <LogOut aria-hidden="true" className="size-4" />
                Use a different wallet
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
