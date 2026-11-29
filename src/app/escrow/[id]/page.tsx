import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { EscrowDetail } from "@/components/escrow/escrow-detail";
import { previewProjects } from "@/lib/sample-data";

type EscrowPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateStaticParams() {
  return previewProjects.map((project) => ({ id: project.id }));
}

async function EscrowContent({ params }: EscrowPageProps) {
  const { id } = await params;
  const project = previewProjects.find((item) => item.id === id);

  if (!project) {
    notFound();
  }

  return <EscrowDetail project={project} />;
}

function EscrowDetailFallback() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading escrow details"
      className="space-y-6"
      role="status"
    >
      <div className="h-4 w-36 animate-pulse rounded bg-white/[0.07]" />
      <div className="surface-card animate-pulse rounded-2xl p-6 sm:p-8">
        <div className="h-4 w-24 rounded bg-white/[0.07]" />
        <div className="mt-4 h-8 w-2/3 rounded bg-white/[0.07]" />
        <div className="mt-3 h-4 w-1/3 rounded bg-white/[0.07]" />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <div className="h-20 rounded-xl bg-white/[0.05]" />
          <div className="h-20 rounded-xl bg-white/[0.05]" />
          <div className="h-20 rounded-xl bg-white/[0.05]" />
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.75fr]">
        <div className="surface-card h-64 animate-pulse rounded-2xl" />
        <div className="surface-card h-64 animate-pulse rounded-2xl" />
      </div>
    </section>
  );
}

export default function EscrowPage({ params }: EscrowPageProps) {
  return (
    <DashboardShell
      description="Milestones, participants, and sample project activity"
      title="Escrow details"
    >
      <Suspense fallback={<EscrowDetailFallback />}>
        <EscrowContent params={params} />
      </Suspense>
    </DashboardShell>
  );
}
