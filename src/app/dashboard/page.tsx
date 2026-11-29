import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export const metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <DashboardShell
      description="A snapshot of your sample workspace"
      title="Overview"
    >
      <DashboardOverview />
    </DashboardShell>
  );
}
