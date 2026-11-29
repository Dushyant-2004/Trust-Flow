import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export const metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <DashboardShell
      description="Escrow agreements associated with your connected wallet"
      title="Overview"
    >
      <DashboardOverview />
    </DashboardShell>
  );
}
