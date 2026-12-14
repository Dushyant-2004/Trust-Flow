import { CreateEscrowForm } from "@/components/escrow/create-escrow-form";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { getEscrowPrefill } from "@/lib/server/messaging";
import { isBackendConfigured } from "@/lib/server/mongo";
import { getSession } from "@/lib/server/session";

export const metadata = {
  title: "Create escrow",
};

// Reading the session cookie for a confirmed-deal prefill makes this dynamic.
export const instant = false;

export default async function CreateEscrowPage({
  searchParams,
}: {
  searchParams: Promise<{ dealId?: string }>;
}) {
  const { dealId } = await searchParams;

  // The prefill is resolved server-side from the agreed conversation; query
  // parameters never carry amounts, wallets or milestones.
  const session =
    dealId && isBackendConfigured() ? await getSession() : null;
  const prefill =
    dealId && session?.role === "client" && session.wallet
      ? await getEscrowPrefill(session.email, dealId).catch(() => null)
      : null;

  return (
    <DashboardShell
      description="Create an on-chain agreement with a freelancer and milestone terms"
      title="Create escrow"
    >
      <CreateEscrowForm prefill={prefill ?? undefined} />
    </DashboardShell>
  );
}
