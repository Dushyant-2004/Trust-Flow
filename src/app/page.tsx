import HelixRibbonHero, {
  type HelixProject,
} from "@/components/ui/helix-ribbon-hero";

const steps: HelixProject[] = [
  {
    src: "/trustflow/agree.svg",
    title: "Agree",
    detail:
      "Client and freelancer set the milestones, amounts and deadlines together. The app hashes the readable brief into the escrow's projectRef, so the brief can always be checked against what was agreed on-chain.",
  },
  {
    src: "/trustflow/fund.svg",
    title: "Fund",
    detail:
      "The client funds the full project total in one transaction before the earliest deadline. Funds sit in the escrow contract, not with TRUSTFLOW. Fee-on-transfer tokens are rejected.",
  },
  {
    src: "/trustflow/submit.svg",
    title: "Submit",
    detail:
      "For each milestone the freelancer submits a deliverable reference before that milestone's deadline. The contract stores only the hash — the readable brief stays off-chain.",
  },
  {
    src: "/trustflow/review.svg",
    title: "Review",
    detail:
      "Only the client can approve a submitted milestone. Approval transfers that milestone's exact amount to the freelancer, atomically in the same transaction.",
  },
  {
    src: "/trustflow/release.svg",
    title: "Release",
    detail:
      "Approved milestones pay out immediately on Arbitrum Sepolia. Unpaid milestones can still be refunded by mutual agreement; a stale refund proposal can be cleared after 7 days.",
  },
  {
    src: "/trustflow/track.svg",
    title: "Track",
    detail:
      "The dashboard scans escrow IDs and shows status, amounts and deadlines for the connected wallet in one place. This is a testnet MVP — never use real funds.",
  },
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
          { label: "Home", href: "/" },
          {
            label: "Features",
            items: [
              {
                label: "Milestone escrow",
                description: "Agree the scope, fund milestones and release payment stage by stage.",
                href: "/create-escrow",
              },
              {
                label: "Live dashboard",
                description: "Track every escrow and its status for your connected wallet.",
                href: "/dashboard",
              },
              {
                label: "Wallet",
                description: "Connect MetaMask and switch to Arbitrum Sepolia.",
                href: "/dashboard",
              },
            ],
          },
          { label: "Dashboard", href: "/dashboard" },
          { label: "Create escrow", href: "/create-escrow" },
        ]}
        signIn={{ label: "Sign In", href: "/dashboard" }}
        cta={{ label: "Get Started", href: "/create-escrow" }}
        count="( 06 stages )"
        bio="TRUSTFLOW is milestone-based escrow for independent work — agree the scope, fund the milestones, and release payment stage by stage."
        scrollHint="Scroll to see the flow"
        background="#06120f"
        foreground="#f4f1e8"
      />
    </main>
  );
}
