import { CreateEscrowForm } from "@/components/escrow/create-escrow-form";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export const metadata = {
  title: "Create escrow",
};

export default function CreateEscrowPage() {
  return (
    <DashboardShell
      description="Create an on-chain agreement with a freelancer and milestone terms"
      title="Create escrow"
    >
      <CreateEscrowForm />
    </DashboardShell>
  );
}
