"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccount, useDisconnect } from "wagmi";
import {
  AlertTriangle,
  BadgeCheck,
  ChevronDown,
  LogOut,
  Mail,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { AUTH_SESSION_QUERY_KEY, useAuthSession } from "@/lib/auth/use-session";
import { setTrustflowRole } from "@/lib/web3/use-trustflow-role";
import { shortenAddress } from "@/lib/web3/wallet-utils";

/**
 * Signed-in profile indicator. Every value comes from the server session, not
 * from local state, so a stale tab cannot claim a verification it never got.
 * The two badges are separate: "Email verified" and "Wallet verified".
 */
export function ProfileBadges() {
  const { data } = useAuthSession();
  const account = useAccount();
  const { disconnectAsync } = useDisconnect();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  // A verified session is the source of truth for the workspace role. This
  // restores the view preference in a new tab or after sessionStorage clears.
  useEffect(() => {
    if (data?.authenticated && data.role) setTrustflowRole(data.role);
  }, [data?.authenticated, data?.role]);

  if (!data?.authenticated) return null;

  const role = data.role === "freelancer" ? "Freelancer" : "Client";
  const emailVerified = Boolean(data.emailVerified);
  const walletVerified = Boolean(data.walletVerified);
  const address = data.wallet ?? account.address;
  const mismatch = Boolean(
    data.wallet &&
      account.status === "connected" &&
      account.address &&
      data.wallet.toLowerCase() !== account.address.toLowerCase(),
  );

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, { authenticated: false });
      try {
        await disconnectAsync();
      } catch {
        // A wallet that is already gone is still a successful sign-out.
      }
      router.replace("/");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-2.5 py-1.5 transition hover:border-tf-ink/40 [&::-webkit-details-marker]:hidden">
        <span className="flex size-8 items-center justify-center rounded-full bg-tf-accent/15 text-tf-accent-soft">
          <ShieldCheck aria-hidden="true" className="size-4" />
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-sm font-semibold leading-tight text-tf-ink">
            {role}
          </span>
          <span className="block font-mono text-[11px] leading-tight text-tf-muted">
            {address ? shortenAddress(address) : "No wallet"}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className="size-4 text-tf-muted" />
      </summary>

      <div className="absolute right-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-tf-ink/12 bg-tf-paper p-4 shadow-2xl shadow-black/50">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-tf-muted">
          Signed in as
        </p>
        <p className="mt-1 truncate text-sm font-semibold text-tf-ink">
          {data.email ?? "—"}
        </p>

        <ul className="mt-3 space-y-2 border-t border-tf-ink/10 pt-3 text-sm">
          <li className="flex items-center gap-2 text-tf-ink/85">
            <Mail aria-hidden="true" className="size-4 text-tf-muted" />
            Email
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold">
              {emailVerified ? (
                <>
                  <BadgeCheck
                    aria-hidden="true"
                    className="size-3.5 text-emerald-300"
                  />
                  Verified
                </>
              ) : (
                <span className="text-amber-200">Not verified</span>
              )}
            </span>
          </li>
          <li className="flex items-center gap-2 text-tf-ink/85">
            <Wallet aria-hidden="true" className="size-4 text-tf-muted" />
            Wallet
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold">
              {walletVerified ? (
                <>
                  <BadgeCheck
                    aria-hidden="true"
                    className="size-3.5 text-emerald-300"
                  />
                  Verified
                </>
              ) : (
                <span className="text-amber-200">Not verified</span>
              )}
            </span>
          </li>
          <li className="flex items-center gap-2 text-tf-ink/85">
            <ShieldCheck aria-hidden="true" className="size-4 text-tf-muted" />
            Role
            <span className="ml-auto text-xs font-semibold text-tf-muted">
              {role}
            </span>
          </li>
        </ul>

        {address && (
          <p className="mt-3 break-all rounded-lg border border-tf-ink/10 bg-tf-ink/[0.03] px-2.5 py-2 font-mono text-[11px] leading-5 text-tf-muted">
            {address}
          </p>
        )}



        {mismatch && (
          <p
            className="mt-3 rounded-lg border border-amber-300/25 bg-amber-300/[0.08] p-2.5 text-xs leading-5 text-amber-100"
            role="alert"
          >
            <AlertTriangle
              aria-hidden="true"
              className="mr-1 inline size-3.5 align-[-2px]"
            />
            The connected wallet is not the one this session verified.
          </p>
        )}

        <button
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-tf-ink/15 px-3 py-2.5 text-sm font-semibold text-tf-ink transition hover:border-tf-ink/40 hover:bg-tf-ink/[0.06] disabled:cursor-wait disabled:opacity-60"
          disabled={signingOut}
          onClick={() => void signOut()}
          type="button"
        >
          <LogOut aria-hidden="true" className="size-4" />
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </details>
  );
}
