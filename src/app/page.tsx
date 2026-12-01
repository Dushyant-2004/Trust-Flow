import HelixRibbonHero, {
  type HelixProject,
} from "@/components/ui/helix-ribbon-hero";

const steps: HelixProject[] = [
  { src: "/trustflow/agree.svg", title: "Agree" },
  { src: "/trustflow/fund.svg", title: "Fund" },
  { src: "/trustflow/submit.svg", title: "Submit" },
  { src: "/trustflow/review.svg", title: "Review" },
  { src: "/trustflow/release.svg", title: "Release" },
  { src: "/trustflow/track.svg", title: "Track" },
];

// First six fill the closing grid; the ribbon rides all twelve.
const projects: HelixProject[] = [...steps, ...steps];

export default function Home() {
  return (
    <main className="w-full">
      <HelixRibbonHero
        brand="TRUSTFLOW"
        greeting="Welcome to"
        name="Trustflow"
        portrait="/trustflow/emblem.svg"
        portraitAlt="TRUSTFLOW shield emblem"
        projects={projects}
        links={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Create escrow", href: "/create-escrow" },
        ]}
        cta={{ label: "Open app", href: "/dashboard" }}
        count="( 06 stages )"
        bio="TRUSTFLOW is milestone-based escrow for independent work — agree the scope, fund the milestones, and release payment stage by stage."
        scrollHint="Scroll to see the flow"
        background="#0b1020"
        foreground="#f7f3ee"
      />
    </main>
  );
}
