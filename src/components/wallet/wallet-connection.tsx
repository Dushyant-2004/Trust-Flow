"use client";

import { Check, LogOut, Wallet } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useTrustflowWallet } from "@/lib/web3/use-trustflow-wallet";
import { setTrustflowRole } from "@/lib/web3/use-trustflow-role";

type WalletConnectionProps = {
  compact?: boolean;
};

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function WalletConnection({ compact = false }: WalletConnectionProps) {
  const wallet = useTrustflowWallet();
  const isHydrated = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  if (!isHydrated) {
    return (
      <button
        aria-busy="true"
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white opacity-70"
        disabled
        type="button"
      >
        <Wallet aria-hidden="true" className="size-4" />
        {compact ? "Loading…" : "Checking wallet…"}
      </button>
    );
  }

  return (
    <div className={`relative flex flex-col items-end ${compact ? "gap-2" : "gap-1.5"}`}>
      {wallet.isConnected ? (
        <div className={`flex ${compact ? "flex-col items-end gap-2" : "flex-wrap items-center justify-end gap-2"}`}>
          <div
            className={`flex items-center gap-2 ${
              compact
                ? "rounded-2xl border border-tf-ink/12 bg-tf-ink/[0.04] p-1.5"
                : ""
            }`}
          >
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium ${
                wallet.isWrongNetwork
                  ? "border-tf-ink bg-tf-ink text-tf-paper"
                  : "border-tf-ink/30 bg-tf-ink/[0.1] text-tf-ink"
              }`}
            >
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  wallet.isWrongNetwork ? "bg-tf-paper" : "bg-tf-ink"
                }`}
              />
              {wallet.networkName}
            </span>
            <span
              aria-label={`Connected wallet ${wallet.shortAddress}`}
              className="inline-flex items-center gap-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.06] px-3 py-2 font-mono text-sm font-medium tracking-wide text-tf-ink"
            >
              <Wallet aria-hidden="true" className="size-4 shrink-0 text-tf-ink" />
              {wallet.shortAddress}
            </span>
            <button
              aria-label="Disconnect wallet"
              className="flex size-10 items-center justify-center rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] text-tf-muted transition hover:border-tf-ink hover:bg-tf-ink hover:text-tf-paper disabled:opacity-50"
              disabled={wallet.isDisconnecting}
              onClick={() => {
                setTrustflowRole(undefined);
                void wallet.disconnect();
              }}
              title="Disconnect wallet"
              type="button"
            >
              <LogOut aria-hidden="true" className="size-4" />
            </button>
          </div>

          {wallet.isWrongNetwork && (
            <div
              className="flex max-w-[22rem] items-center gap-3 rounded-xl border border-tf-ink bg-tf-ink/[0.04] px-3 py-2 text-sm text-tf-ink"
              role="alert"
            >
              <span>Wrong network</span>
              <button
                className="font-semibold underline decoration-tf-ink/40 underline-offset-2 transition hover:opacity-70 disabled:opacity-50"
                disabled={wallet.isSwitchingNetwork}
                onClick={() => void wallet.switchNetwork()}
                type="button"
              >
                {wallet.isSwitchingNetwork ? "Switching…" : "Switch to Arbitrum Sepolia"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-wait disabled:opacity-70"
          disabled={wallet.isConnecting}
          onClick={() => void wallet.connect()}
          type="button"
        >
          <Wallet aria-hidden="true" className="size-4" />
          {wallet.isConnecting
            ? "Connecting…"
            : compact
              ? "Connect wallet"
              : "Connect MetaMask"}
        </button>
      )}

      {wallet.isConnected && !wallet.isWrongNetwork && (
        <span className="sr-only">
          <Check aria-hidden="true" /> Connected to {wallet.networkName}
        </span>
      )}

      {wallet.actionError && (
        <p
          className="max-w-[20rem] text-right text-sm leading-5 text-tf-ink font-medium"
          role="alert"
        >
          {wallet.actionError}
        </p>
      )}
    </div>
  );
}
