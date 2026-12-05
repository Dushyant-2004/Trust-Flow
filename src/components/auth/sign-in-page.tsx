"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AuthSwitchCard } from "@/components/auth/auth-switch-card";

/** Full-page host for the shared sign-in card. */
export function SignInPage() {
  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#667eea_0%,#764ba2_100%)] p-4 sm:p-6">
      <Link
        className="absolute left-4 top-4 inline-flex items-center gap-1.5 text-sm font-medium text-white/85 transition hover:text-white"
        href="/"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Home
      </Link>

      <AuthSwitchCard
        className="mt-8 w-full max-w-[1440px] md:h-[calc(100svh-6rem)] md:max-h-[760px] md:rounded-[28px] md:[&_h2]:text-3xl md:[&_p]:text-base md:[&_p]:leading-7 md:[&_button]:text-base md:[&_input]:h-14 md:[&_input]:text-base md:[&_label_span]:text-base"
      />

      <p className="absolute inset-x-6 bottom-3 text-center text-xs leading-5 text-white/70">
        Testnet MVP on Arbitrum Sepolia. Signing costs no gas and never moves
        funds.
      </p>
    </main>
  );
}
