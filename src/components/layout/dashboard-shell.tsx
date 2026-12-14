"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  CheckCheck,
  Clock,
  FileUp,
  History,
  Home,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  Menu,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { useAccount } from "wagmi";
import { ProfileBadges } from "@/components/auth/profile-badges";
import { PreviewBanner } from "@/components/ui/preview-banner";
import { WalletConnection } from "@/components/wallet/wallet-connection";

type NavItem = {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  /** Only highlight on the exact URL, not its child routes. */
  exact?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const clientNavigation: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
      { label: "Client Profile", href: "/client/profile", icon: UserRound },
      { label: "Escrow Projects", href: "/dashboard/projects", icon: Briefcase },
      { label: "Freelancers", href: "/dashboard/freelancers", icon: Users },
    ],
  },
  {
    label: "Manage",
    items: [
      { label: "Pending Approvals", href: "/dashboard/approvals", icon: CheckCheck },
      { label: "Transactions", href: "/dashboard/transactions", icon: ArrowLeftRight },
      { label: "Refund History", href: "/dashboard/refunds", icon: RotateCcw },
      { label: "Messages", href: "/dashboard/messages", icon: MessageSquare },
    ],
  },
  {
    label: "Preferences",
    items: [
      { label: "Settings", href: "/dashboard/settings", icon: Settings },
      { label: "Help & Support", href: "/dashboard/help", icon: LifeBuoy },
    ],
  },
];

const freelancerNavigation: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/freelancer", icon: LayoutDashboard, exact: true },
      { label: "Profile", href: "/freelancer/profile", icon: UserRound },
      { label: "Messages", href: "/freelancer/messages", icon: MessageSquare },
      { label: "Chat Requests", href: "/freelancer/requests", icon: Inbox },
      { label: "My Projects", href: "/freelancer/projects", icon: Briefcase },
      { label: "Active Escrows", href: "/freelancer/active", icon: ArrowUpRight },
      { label: "Submit Milestone", href: "/freelancer/submit", icon: FileUp },
      { label: "Pending Payments", href: "/freelancer/payments", icon: Clock },
      { label: "Payment History", href: "/freelancer/history", icon: History },
      { label: "Settings", href: "/freelancer/settings", icon: Settings },
    ],
  },
];

const navigationByVariant = {
  client: clientNavigation,
  freelancer: freelancerNavigation,
} as const;

type DashboardShellProps = {
  title: string;
  description: string;
  children: ReactNode;
  /** Which dashboard this shell frames; controls the sidebar and its CTA. */
  variant?: "client" | "freelancer";
};

function NavigationLinks({
  pathname,
  onNavigate,
  groups,
}: {
  pathname: string;
  onNavigate?: () => void;
  groups: readonly NavGroup[];
}) {
  return (
    <>
      {groups.map((group) => (
        <div className="mb-6 last:mb-0" key={group.label}>
          <p className="mb-2 px-3.5 text-sm font-semibold uppercase tracking-[0.18em] text-tf-muted">
            {group.label}
          </p>
          <nav aria-label={`${group.label} navigation`} className="grid gap-1">
            {group.items.map(({ label, href, icon: Icon, exact }) => {
              const isActive = exact
                ? pathname === href
                : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-base transition ${
                    isActive
                      ? "bg-tf-accent/15 font-semibold text-tf-ink"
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
          </nav>
        </div>
      ))}
    </>
  );
}

function ActiveNavigationLinks({
  onNavigate,
  groups,
}: {
  onNavigate?: () => void;
  groups: readonly NavGroup[];
}) {
  const pathname = usePathname();
  return (
    <NavigationLinks groups={groups} onNavigate={onNavigate} pathname={pathname} />
  );
}

function SidebarContent({ variant }: { variant: "client" | "freelancer" }) {
  const groups = navigationByVariant[variant];
  const account = useAccount();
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
        <Suspense fallback={<NavigationLinks groups={groups} pathname="" />}>
          <ActiveNavigationLinks groups={groups} />
        </Suspense>
        {variant === "client" && (
          <Link
            className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-tf-accent px-3 py-3.5 text-base font-bold text-white shadow-lg shadow-tf-accent/20 transition hover:bg-tf-accent-soft"
            href="/create-escrow"
          >
            <Plus aria-hidden="true" className="size-5" />
            Create Escrow
          </Link>
        )}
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
          {variant === "freelancer" && account.address && (
            <p className="mt-3 break-all border-t border-tf-ink/10 pt-3 font-mono text-sm text-tf-muted">
              {account.address}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

export function DashboardShell({
  title,
  description,
  children,
  variant = "client",
}: DashboardShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const groups = navigationByVariant[variant];

  return (
    <div className="workspace min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-tf-ink/10 bg-tf-paper/95 md:flex">
        <SidebarContent variant={variant} />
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
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <Link
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3.5 text-base font-medium text-tf-ink transition hover:border-tf-ink/50 hover:bg-tf-ink/10 hover:text-tf-ink"
                href="/"
              >
                <Home aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">Home</span>
              </Link>
              <ProfileBadges />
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
                <Suspense fallback={<NavigationLinks groups={groups} pathname="" />}>
                  <ActiveNavigationLinks
                    groups={groups}
                    onNavigate={() => setMenuOpen(false)}
                  />
                </Suspense>
                {variant === "client" && (
                  <Link
                    className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-tf-accent px-3.5 py-3 text-base font-bold text-white"
                    href="/create-escrow"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Plus aria-hidden="true" className="size-5" />
                    Create Escrow
                  </Link>
                )}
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
