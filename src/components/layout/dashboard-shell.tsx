"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  ShieldCheck,
  Home,
  LayoutDashboard,
  Menu,
  Plus,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { PreviewBanner } from "@/components/ui/preview-banner";
import { WalletConnection } from "@/components/wallet/wallet-connection";

const navigation = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Escrow projects", href: "/dashboard#projects", icon: ArrowUpRight },
];

type DashboardShellProps = {
  title: string;
  description: string;
  children: ReactNode;
};

function NavigationLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <>
      {navigation.map(({ label, href, icon: Icon }) => {
        const isActive = pathname === "/dashboard" && label === "Overview";
        return (
          <Link
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-base transition ${
              isActive
                ? "bg-tf-ink/12 font-semibold text-tf-ink"
                : "text-tf-muted hover:bg-tf-ink/[0.06] hover:text-tf-ink"
            }`}
            href={href}
            key={label}
            onClick={onNavigate}
          >
            <Icon aria-hidden="true" className="size-5" />
            {label}
          </Link>
        );
      })}
    </>
  );
}

function ActiveNavigationLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return <NavigationLinks onNavigate={onNavigate} pathname={pathname} />;
}

function SidebarContent() {
  return (
    <>
      <div className="px-6 py-6">
        <Link
          aria-label="TRUSTFLOW home"
          className="inline-flex items-center gap-3"
          href="/"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-tf-ink text-tf-paper shadow-lg shadow-black/10">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </span>
          <span className="text-base font-bold tracking-[0.18em] text-tf-ink">
            TRUSTFLOW
          </span>
        </Link>
      </div>
      <div className="mx-4 border-t border-tf-ink/10" />
      <div className="px-4 pt-6">
        <p className="mb-3 px-3.5 text-[13px] font-semibold uppercase tracking-[0.18em] text-tf-muted">
          Workspace
        </p>
        <nav aria-label="Workspace navigation" className="grid gap-1">
          <Suspense fallback={<NavigationLinks pathname="" />}>
            <ActiveNavigationLinks />
          </Suspense>
        </nav>
        <Link
          className="mt-7 flex items-center justify-center gap-2 rounded-xl bg-tf-ink px-3 py-3.5 text-base font-bold text-tf-paper transition hover:bg-[#2b2b2b]"
          href="/create-escrow"
        >
          <Plus aria-hidden="true" className="size-5" />
          Create escrow
        </Link>
      </div>
      <div className="mt-auto p-4">
        <div className="rounded-2xl border border-tf-ink/20 bg-tf-ink/[0.06] p-4">
          <div className="flex size-9 items-center justify-center rounded-lg bg-tf-ink/15 text-tf-ink">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </div>
          <p className="mt-3 text-base font-semibold text-tf-ink">
            Testnet preview
          </p>
          <p className="mt-1 text-sm leading-6 text-tf-muted">
            Arbitrum Sepolia only. Never use real funds.
          </p>
        </div>
      </div>
    </>
  );
}

export function DashboardShell({
  title,
  description,
  children,
}: DashboardShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="workspace min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-tf-ink/10 bg-tf-paper/95 md:flex">
        <SidebarContent />
      </aside>

      <div className="min-h-screen md:pl-72">
        <header className="sticky top-0 z-20 border-b border-tf-ink/10 bg-tf-paper/90 backdrop-blur-xl">
          <div className="mx-auto flex min-h-[84px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-expanded={menuOpen}
                aria-label={menuOpen ? "Close navigation" : "Open navigation"}
                className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-tf-ink/15 text-tf-ink md:hidden"
                onClick={() => setMenuOpen((open) => !open)}
                type="button"
              >
                {menuOpen ? (
                  <X aria-hidden="true" className="size-5" />
                ) : (
                  <Menu aria-hidden="true" className="size-5" />
                )}
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold tracking-tight text-tf-ink sm:text-2xl">
                  {title}
                </h1>
                <p className="hidden truncate text-base text-tf-muted sm:block">
                  {description}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <Link
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3.5 text-base font-medium text-tf-ink transition hover:border-tf-ink/50 hover:bg-tf-ink/10 hover:text-tf-ink"
                href="/"
              >
                <Home aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">Home</span>
              </Link>
              <WalletConnection compact />
            </div>
          </div>
          <AnimatePresence>
            {menuOpen && (
              <motion.nav
                animate={{ opacity: 1, height: "auto" }}
                aria-label="Mobile workspace navigation"
                className="overflow-hidden border-t border-tf-ink/10 px-5 py-4 md:hidden"
                exit={{ opacity: 0, height: 0 }}
                initial={{ opacity: 0, height: 0 }}
              >
                <div className="grid gap-1">
                  <Suspense fallback={<NavigationLinks pathname="" />}>
                    <ActiveNavigationLinks
                      onNavigate={() => setMenuOpen(false)}
                    />
                  </Suspense>
                  <Link
                    className="mt-2 flex items-center gap-3 rounded-xl bg-tf-ink px-3.5 py-3 text-base font-bold text-tf-paper"
                    href="/create-escrow"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Plus aria-hidden="true" className="size-5" />
                    Create escrow
                  </Link>
                </div>
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        <main className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9">
          <PreviewBanner />
          <div className="mt-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
