import { CreateEscrowForm } from "@/components/escrow/create-escrow-form";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export const metadata = {
  title: "Create escrow",
};

export default function CreateEscrowPage() {
  return (
    <DashboardShell
      description="Describe the project and divide it into milestones"
      title="Create escrow"
    >
      <CreateEscrowForm />
    </DashboardShell>
  );
}
