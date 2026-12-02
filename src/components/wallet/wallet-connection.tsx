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
        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-indigo-300/20 bg-indigo-400 px-3.5 text-sm font-semibold text-slate-950 opacity-70 sm:px-4"
        disabled
        type="button"
      >
        <Wallet aria-hidden="true" className="size-4" />
        {compact ? "Loading wallet..." : "Checking wallet..."}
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
                ? "rounded-2xl border border-white/[0.09] bg-white/[0.035] p-1.5"
                : ""
            }`}
          >
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium ${
                wallet.isWrongNetwork
                  ? "border-amber-300/20 bg-amber-300/[0.08] text-amber-100"
                  : "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-100"
              }`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${
                  wallet.isWrongNetwork ? "bg-amber-200" : "bg-emerald-200"
                }`}
              />
              {wallet.networkName}
            </span>
            <span
              aria-label={`Connected wallet ${wallet.shortAddress}`}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#101a31] px-3 py-2 font-mono text-sm font-medium tracking-wide text-slate-100"
            >
              <Wallet aria-hidden="true" className="size-3.5 shrink-0 text-indigo-300" />
              {wallet.shortAddress}
            </span>
            <button
              aria-label="Disconnect wallet"
              className="flex size-9 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] text-slate-300 transition hover:border-rose-300/20 hover:bg-rose-300/[0.07] hover:text-rose-100 disabled:opacity-50"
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
              className="flex max-w-[20rem] items-center gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.07] px-3 py-2 text-xs text-amber-100"
              role="alert"
            >
              <span>Wrong network</span>
              <button
                className="font-semibold underline decoration-amber-100/40 underline-offset-2 transition hover:text-white disabled:opacity-50"
                disabled={wallet.isSwitchingNetwork}
                onClick={() => void wallet.switchNetwork()}
                type="button"
              >
                {wallet.isSwitchingNetwork ? "Switching..." : "Switch to Arbitrum Sepolia"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-indigo-300/20 bg-indigo-400 px-3.5 text-sm font-semibold text-slate-950 transition hover:bg-indigo-300 disabled:cursor-wait disabled:opacity-70 sm:px-4"
          disabled={wallet.isConnecting}
          onClick={() => void wallet.connect()}
          type="button"
        >
          <Wallet aria-hidden="true" className="size-4" />
          {wallet.isConnecting
            ? "Connecting..."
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
          className="max-w-[18rem] text-right text-xs leading-5 text-rose-200"
          role="alert"
        >
          {wallet.actionError}
        </p>
      )}
    </div>
  );
}
