import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Menu, ShieldCheck } from "lucide-react";
import { WalletConnection } from "@/components/wallet/wallet-connection";

export function TrustflowBrand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      aria-label="TRUSTFLOW home"
      className="inline-flex items-center gap-2.5"
      href="/"
    >
      <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-500 text-white shadow-lg shadow-indigo-950/30">
        <ShieldCheck aria-hidden="true" className="size-5" />
      </span>
      {!compact && (
        <span className="text-base font-bold tracking-[0.14em] text-white">
          TRUSTFLOW
        </span>
      )}
    </Link>
  );
}

export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen overflow-hidden">
      <header className="relative z-10 border-b border-white/[0.06]">
        <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between py-3 px-5 sm:px-8">
          <TrustflowBrand />
          <nav aria-label="Main navigation" className="hidden items-center gap-8 xl:flex">
            <Link className="whitespace-nowrap text-base text-slate-300 transition hover:text-white" href="#how-it-works">
              How it works
            </Link>
            <Link className="whitespace-nowrap text-base text-slate-300 transition hover:text-white" href="#benefits">
              Benefits
            </Link>
            <Link className="whitespace-nowrap text-base text-slate-300 transition hover:text-white" href="/dashboard">
              Dashboard
            </Link>
          </nav>
          <div className="hidden items-center gap-3 xl:flex">
            <WalletConnection compact />
            <Link
              className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-base font-semibold text-slate-950 transition hover:bg-indigo-100"
              href="/create-escrow"
            >
              Get started <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <details className="group relative xl:hidden">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg border border-white/10 text-sm text-slate-200">
              <span className="sr-only">Open navigation menu</span>
              <Menu aria-hidden="true" className="size-4" />
            </summary>
            <nav className="absolute right-0 top-12 z-20 grid w-80 max-w-[calc(100vw-2.5rem)] gap-1 rounded-xl border border-white/10 bg-[#151e37] p-2 shadow-2xl">
              <Link className="rounded-lg px-3 py-2.5 text-base text-slate-200 hover:bg-white/5" href="#how-it-works">How it works</Link>
              <Link className="rounded-lg px-3 py-2.5 text-base text-slate-200 hover:bg-white/5" href="#benefits">Benefits</Link>
              <Link className="rounded-lg px-3 py-2.5 text-base text-slate-200 hover:bg-white/5" href="/dashboard">Dashboard</Link>
              <Link className="rounded-lg px-3 py-2.5 text-base text-indigo-200 hover:bg-white/5" href="/create-escrow">Get started</Link>
              <div className="border-t border-white/10 px-2 pt-3">
                <WalletConnection compact />
              </div>
            </nav>
          </details>
        </div>
      </header>
      {children}
    </div>
  );
}
