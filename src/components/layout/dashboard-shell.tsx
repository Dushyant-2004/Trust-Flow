"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  CircleHelp,
  Home,
  LayoutDashboard,
  Menu,
  Plus,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { TrustflowBrand } from "@/components/layout/site-shell";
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
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
              isActive
                ? "bg-indigo-400/10 font-medium text-indigo-100"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
            }`}
            href={href}
            key={label}
            onClick={onNavigate}
          >
            <Icon aria-hidden="true" className="size-[17px]" />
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
        <TrustflowBrand />
      </div>
      <div className="mx-4 border-t border-white/[0.07]" />
      <div className="px-4 pt-6">
        <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
          Workspace
        </p>
        <nav aria-label="Workspace navigation" className="grid gap-1">
          <Suspense fallback={<NavigationLinks pathname="" />}>
            <ActiveNavigationLinks />
          </Suspense>
        </nav>
        <Link
          className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-indigo-400 px-3 py-3 text-sm font-semibold text-slate-950 transition hover:bg-indigo-300"
          href="/create-escrow"
        >
          <Plus aria-hidden="true" className="size-4" />
          Create escrow
        </Link>
      </div>
      <div className="mt-auto p-4">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
          <div className="flex size-8 items-center justify-center rounded-lg bg-violet-400/10 text-violet-200">
            <CircleHelp aria-hidden="true" className="size-4" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-100">
            Preview workspace
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Explore sample flows. No blockchain actions are enabled.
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
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.07] bg-[#0c1327]/90 md:flex">
        <SidebarContent />
      </aside>

      <div className="min-h-screen md:pl-64">
        <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0d152b]/90 backdrop-blur-xl">
          <div className="mx-auto flex min-h-[76px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-expanded={menuOpen}
                aria-label={menuOpen ? "Close navigation" : "Open navigation"}
                className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-300 md:hidden"
                onClick={() => setMenuOpen((open) => !open)}
                type="button"
              >
                {menuOpen ? (
                  <X aria-hidden="true" className="size-4" />
                ) : (
                  <Menu aria-hidden="true" className="size-4" />
                )}
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-white sm:text-lg">
                  {title}
                </h1>
                <p className="hidden truncate text-sm text-slate-400 sm:block">
                  {description}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <Link
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 text-sm font-medium text-slate-200 transition hover:border-indigo-300/30 hover:bg-indigo-300/[0.08] hover:text-white"
                href="/"
              >
                <Home aria-hidden="true" className="size-4" />
                Home
              </Link>
              <WalletConnection compact />
            </div>
          </div>
          <AnimatePresence>
            {menuOpen && (
              <motion.nav
                animate={{ opacity: 1, height: "auto" }}
                aria-label="Mobile workspace navigation"
                className="overflow-hidden border-t border-white/[0.07] px-5 py-4 md:hidden"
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
                    className="mt-2 flex items-center gap-3 rounded-xl bg-indigo-400 px-3 py-2.5 text-sm font-semibold text-slate-950"
                    href="/create-escrow"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Create escrow
                  </Link>
                </div>
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        <main className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 sm:py-8">
          <PreviewBanner />
          <div className="mt-7">{children}</div>
        </main>
      </div>
    </div>
  );
}
