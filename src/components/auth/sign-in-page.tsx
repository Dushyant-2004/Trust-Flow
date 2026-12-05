"use client";

import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { OnboardingFlow } from "@/components/auth/onboarding-flow";

/**
 * Full-page host for the same onboarding component used by the landing modal.
 * The flow itself resumes from the server session and redirects on success.
 */
export function SignInPage() {
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-[#0b0b12] px-4 py-10 text-tf-ink">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(108,92,246,0.22),transparent_60%)]"
      />

      <div className="relative w-full max-w-lg">
        <Link
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
          href="/"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to home
        </Link>

        <div className="rounded-2xl border border-tf-line bg-tf-paper p-5 shadow-[0_30px_90px_rgba(0,0,0,0.45)] sm:p-8">
          <div className="mb-6 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-tf-muted">
            <ShieldCheck aria-hidden="true" className="size-4 text-tf-accent-soft" />
            Secure sign in
          </div>
          <OnboardingFlow />
        </div>

        <p className="mt-4 text-center text-xs leading-5 text-tf-muted">
          Testnet MVP on Arbitrum Sepolia. Signing costs no gas and never moves
          funds.
        </p>
      </div>
    </main>
  );
}
