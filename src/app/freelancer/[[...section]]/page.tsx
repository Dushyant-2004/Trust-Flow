import { notFound } from "next/navigation";
import {
  FreelancerDashboard,
  type FreelancerSection,
} from "@/components/dashboard/freelancer-dashboard";
import { SessionWalletGuard } from "@/components/auth/session-wallet-guard";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";

const sections: Record<FreelancerSection, { title: string; description: string }> = {
  projects: {
    title: "My projects",
    description: "Every escrow that names this wallet as the freelancer",
  },
  active: {
    title: "Active escrows",
    description: "Funded agreements with milestones still open",
  },
  submit: {
    title: "Submit milestone",
    description: "Hand in work and store its reference hash on-chain",
  },
  payments: {
    title: "Pending payments",
    description: "Milestones inside escrow that have not paid out yet",
  },
  history: {
    title: "Payment history",
    description: "USDC released to you, with Arbiscan receipts",
  },
  settings: {
    title: "Settings",
    description: "Wallet, network and contract details",
  },
};

const overview = {
  title: "Freelancer dashboard",
  description: "Milestones, submissions and USDC payouts on Arbitrum Sepolia",
};

function isSection(value: string): value is FreelancerSection {
  return Object.prototype.hasOwnProperty.call(sections, value);
}

export const metadata = {
  title: "Freelancer dashboard",
};

// The section comes from the URL, so this route blocks on `params` instead of
// prerendering a placeholder.
export const instant = false;

export default async function FreelancerPage({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  const session = await requireVerifiedSession("freelancer");
  const key = section?.[0];
  if (key && !isSection(key)) notFound();
  const current = key && isSection(key) ? key : undefined;
  const meta = current ? sections[current] : overview;

  return (
    <DashboardShell
      description={meta.description}
      title={meta.title}
      variant="freelancer"
    >
      <SessionWalletGuard>
        <FreelancerDashboard initialRole={session.role} section={current} />
      </SessionWalletGuard>
    </DashboardShell>
  );
}
