"use client";

import Link from "next/link";
import { type ReactNode } from "react";
import { useAccount, useDisconnect } from "wagmi";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { useAuthSession } from "@/lib/auth/use-session";
import { shortenAddress } from "@/lib/web3/wallet-utils";

/**
 * Client-side companion to the server gate. The server decides access; this
 * only catches a wallet that changed after sign-in. Connecting a different
 * wallet than the session verified hides the workspace until it is re-verified.
 */
export function SessionWalletGuard({ children }: { children: ReactNode })
 {
  const { data } = useAuthSession();
  const account = useAccount();
  const { disconnectAsync } = useDisconnect();

  const verifiedWallet = data?.authenticated ? data.wallet : null;
  const walletChanged = Boolean(
    data?.walletVerified &&
      verifiedWallet &&
      account.status === "connected" &&
      account.address &&
      verifiedWallet.toLowerCase() !== account.address.toLowerCase(),
  );

  if (!walletChanged || !verifiedWallet) return <>{children}</>;

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] p-6 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-300/10 text-amber-200">
        <AlertTriangle aria-hidden="true" className="size-6" />
      </span>
      <h2 className="mt-4 text-xl font-semibold text-tf-ink">
        This wallet is not verified for your session
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-tf-muted">
        Your session was verified with{" "}
        <span className="font-mono text-tf-ink/85">
          {shortenAddress(verifiedWallet)}
        </span>
        . Disconnect this wallet and reconnect the verified one, or verify the
        new wallet with a signature.
      </p>
      <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
        <Link
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
          href="/signin"
        >
          <ShieldCheck aria-hidden="true" className="size-4" />
          Verify this wallet
        </Link>
        <button
          className="inline-flex h-11 items-center justify-center rounded-xl border border-tf-ink/15 px-4 text-sm font-semibold text-tf-ink transition hover:border-tf-ink/40 hover:bg-tf-ink/[0.06]"
          onClick={() => void disconnectAsync().catch(() => undefined)}
          type="button"
        >
          Disconnect wallet
        </button>
      </div>
    </div>
  );
}
