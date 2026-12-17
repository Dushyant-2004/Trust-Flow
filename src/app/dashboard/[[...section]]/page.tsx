import { notFound } from "next/navigation";
import {
  DashboardOverview,
  type ClientSection,
} from "@/components/dashboard/dashboard-overview";
import { SessionWalletGuard } from "@/components/auth/session-wallet-guard";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";

const sections: Record<ClientSection, { title: string; description: string }> = {
  projects: {
    title: "Escrow projects",
    description: "Every escrow that names this wallet as the client",
  },
  approvals: {
    title: "Pending approvals",
    description: "Milestones freelancers submitted and are waiting on you",
  },
  transactions: {
    title: "Transactions",
    description: "On-chain activity for your escrows on Arbitrum Sepolia",
  },
  refunds: {
    title: "Refund history",
    description: "Milestones returned to you from escrow",
  },
  settings: {
    title: "Settings",
    description: "Wallet, network and contract details",
  },
  help: {
    title: "Help & support",
    description: "Answers for the client side of TRUSTFLOW",
  },
};

const overview = {
  title: "Overview",
  description: "Escrow agreements associated with your connected wallet",
};

function isSection(value: string): value is ClientSection {
  return Object.prototype.hasOwnProperty.call(sections, value);
}

export const metadata = {
  title: "Client dashboard",
};

// The section comes from the URL, so this route blocks on `params` instead of
// prerendering a placeholder.
export const instant = false;

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  const session = await requireVerifiedSession("client");
  const key = section?.[0];
  if (key && !isSection(key)) notFound();
  const current = key && isSection(key) ? key : undefined;
  const meta = current ? sections[current] : overview;

  return (
    <DashboardShell description={meta.description} title={meta.title}>
      <SessionWalletGuard>
        <DashboardOverview initialRole={session.role} section={current} />
      </SessionWalletGuard>
    </DashboardShell>
  );
}
