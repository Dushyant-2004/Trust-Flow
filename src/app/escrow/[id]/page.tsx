import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { OnchainEscrowDetail } from "@/components/escrow/onchain-escrow-detail";
import { getSession } from "@/lib/server/session";

type EscrowPageProps = {
  params: Promise<{ id: string }>;
};

// Reading the session cookie picks the matching sidebar for a signed-in visitor.
export const instant = false;

export default async function EscrowPage({ params }: EscrowPageProps) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id)) notFound();
  const session = await getSession();
  const isFreelancer = session?.role === "freelancer";

  return (
    <DashboardShell
      description="Read agreement terms and milestone status from Arbitrum Sepolia"
      title="Escrow details"
      variant={isFreelancer ? "freelancer" : "client"}
    >
      <OnchainEscrowDetail
        dashboardHref={isFreelancer ? "/freelancer" : "/dashboard"}
        escrowId={id}
      />
    </DashboardShell>
  );
}
