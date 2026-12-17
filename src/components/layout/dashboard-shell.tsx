"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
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
  RotateCcw,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import {
  Suspense,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { ProfileBadges } from "@/components/auth/profile-badges";
import { PreviewBanner } from "@/components/ui/preview-banner";
import {
  CHAT_REQUEST_INBOX_KEY,
  fetchChatRequestInbox,
} from "@/lib/messaging-client";
import type { ChatRequestInbox } from "@/lib/messaging";
import { WalletConnection } from "@/components/wallet/wallet-connection";

type NavItem = {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  /** Only highlight on the exact URL, not its child routes. */
  exact?: boolean;
  /** Unread count shown as a bell at the end of the row. */
  badge?: number;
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
      { label: "Chat Requests", href: "/dashboard/requests", icon: Inbox },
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
          <p className="mb-2 px-3.5 text-[15px] font-semibold uppercase tracking-[0.18em] text-tf-muted">
            {group.label}
          </p>
          <nav aria-label={`${group.label} navigation`} className="grid gap-1">
            {group.items.map(({ label, href, icon: Icon, exact, badge }) => {
              const isActive = exact
                ? pathname === href
                : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-lg transition ${
                    isActive
                      ? "bg-tf-accent/15 font-semibold text-tf-ink"
                      : "text-tf-muted hover:bg-tf-ink/[0.06] hover:text-tf-ink"
                  }`}
                  href={href}
                  key={label}
                  onClick={onNavigate}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {badge ? (
                    <span
                      aria-label={`${badge} unread chat ${badge === 1 ? "request" : "requests"}`}
                      className="flex shrink-0 items-center gap-1 rounded-full bg-tf-accent/20 px-2 py-0.5 text-xs font-bold text-tf-accent-soft"
                    >
                      <Bell aria-hidden="true" className="size-3.5" />
                      {badge}
                    </span>
                  ) : null}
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

const subscribeNoop = () => () => {};

function SidebarContent({
  groups,
  showAddress,
}: {
  groups: readonly NavGroup[];
  showAddress: boolean;
}) {
  const account = useAccount();
  const isHydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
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
          <span className="text-lg font-bold tracking-[0.18em] text-tf-ink">
            TRUSTFLOW
          </span>
        </Link>
      </div>
      <div className="mx-4 border-t border-tf-ink/10" />
      {/* Only the link list scrolls, so the testnet notice stays fully visible.
          The scrollbar is hidden; the list still scrolls with the wheel/trackpad. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Suspense fallback={<NavigationLinks groups={groups} pathname="" />}>
          <ActiveNavigationLinks groups={groups} />
        </Suspense>
      </div>
      <div className="shrink-0 p-4">
        <div className="rounded-2xl border border-tf-ink/20 bg-tf-ink/[0.06] p-4">
          <div className="flex size-9 items-center justify-center rounded-lg bg-tf-ink/15 text-tf-ink">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </div>
          <p className="mt-3 text-lg font-semibold text-tf-ink">
            Testnet preview
          </p>
          <p className="mt-1 text-[15px] leading-6 text-tf-muted">
            Arbitrum Sepolia only. Never use real funds.
          </p>
          {showAddress && isHydrated && account.address && (
            <p className="mt-3 break-all border-t border-tf-ink/10 pt-3 font-mono text-sm text-tf-muted">
              {account.address}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

/** Popup for a freelancer when a client's chat request arrives. */
function ChatRequestAlert({ inbox }: { inbox: ChatRequestInbox }) {
  const [dismissedRequestId, setDismissedRequestId] = useState<string | null>(
    null,
  );
  const latest = inbox.latest;
  if (!latest || dismissedRequestId === latest.id) return null;

  const clientLabel = latest.clientName
    || (latest.clientUsername ? `@${latest.clientUsername}` : "Client");

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-40 w-[min(22rem,calc(100vw-2.5rem))] rounded-2xl border border-tf-ink/15 bg-tf-paper p-4 shadow-2xl shadow-black/40"
      role="status"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-tf-accent/15 text-tf-accent-soft">
          <Bell aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-tf-ink">
            {inbox.unseen > 1
              ? `${inbox.unseen} new chat requests`
              : "New chat request"}
          </p>
          <p className="mt-1 truncate text-sm text-tf-ink/85">
            Client: {clientLabel}
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-tf-ink/80">
            Proposal: {latest.title}
          </p>
          <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-tf-muted">
            {latest.description || latest.initialMessage}
          </p>
          {latest.description && latest.initialMessage && (
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-tf-muted">
              Message: {latest.initialMessage}
            </p>
          )}
        </div>
        <button
          aria-label="Dismiss chat request notice"
          className="-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-tf-muted transition hover:bg-tf-ink/10 hover:text-tf-ink"
          onClick={() => setDismissedRequestId(latest.id)}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <Link
        className="mt-3 flex h-10 items-center justify-center rounded-xl bg-tf-accent px-3 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
        href="/freelancer/requests"
      >
        Review request
      </Link>
    </div>
  );
}

function ChatRequestPopup({ inbox }: { inbox: ChatRequestInbox }) {
  const pathname = usePathname();
  if (pathname === "/freelancer/requests") return null;
  return <ChatRequestAlert inbox={inbox} />;
}

export function DashboardShell({
  title,
  description,
  children,
  variant = "client",
}: DashboardShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isFreelancer = variant === "freelancer";

  const inboxQuery = useQuery({
    queryKey: CHAT_REQUEST_INBOX_KEY,
    queryFn: fetchChatRequestInbox,
    enabled: isFreelancer,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
    retry: 1,
  });

  const unseen = isFreelancer ? (inboxQuery.data?.unseen ?? 0) : 0;

  const groups = useMemo(
    () =>
      navigationByVariant[variant].map((group) => ({
        ...group,
        items: group.items.map((item) =>
          item.href === "/freelancer/requests" && unseen > 0
            ? { ...item, badge: unseen }
            : item,
        ),
      })),
    [variant, unseen],
  );

  return (
    <div className="workspace min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-tf-ink/10 bg-tf-paper/95 md:flex">
        <SidebarContent groups={groups} showAddress={isFreelancer} />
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
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        <main className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9">
          <PreviewBanner />
          {isFreelancer && inboxQuery.isError && (
            <p className="mt-4 text-sm text-red-400" role="alert">
              Chat request notifications could not be loaded. Refresh to try again.
            </p>
          )}
          <div className="mt-8">{children}</div>
        </main>
      </div>

      {isFreelancer && unseen > 0 && inboxQuery.data && (
        <Suspense fallback={null}>
          <ChatRequestPopup inbox={inboxQuery.data} />
        </Suspense>
      )}
    </div>
  );
}
