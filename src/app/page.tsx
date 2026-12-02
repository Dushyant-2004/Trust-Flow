import { BookOpen, ExternalLink, Wallet } from "lucide-react";
import HelixRibbonHero, {
  type HelixProject,
} from "@/components/ui/helix-ribbon-hero";
import { RoleChooser } from "@/components/landing/role-chooser";
import { HomeTheme } from "@/components/landing/home-theme";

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
    <HomeTheme>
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
        signIn={{ label: "Sign In", href: "/#roles" }}
        cta={{ label: "Get Started", href: "/create-escrow" }}
        count=""
        bio="Money sits in escrow, not in a promise. TRUSTFLOW locks each milestone's payment up front and releases it when the work is approved — clients pay for what ships, freelancers get paid when it does."
        scrollHint="Scroll to see the flow"
        background="var(--home-bg)"
        foreground="var(--home-fg)"
      />
      <RoleChooser />
      <SiteFooter />
    </HomeTheme>
  );
}

const footerLinks = [
  { label: "Create escrow", href: "/create-escrow" },
  { label: "Dashboard", href: "/dashboard" },
  { label: "Home", href: "/" },
];

const footerSocial = [
  { label: "Arbitrum Sepolia explorer", hint: "Sepolia block explorer", href: "https://sepolia.arbiscan.io", Icon: ExternalLink },
  { label: "MetaMask wallet", hint: "MetaMask wallet", href: "https://metamask.io", Icon: Wallet },
  { label: "Arbitrum documentation", hint: "Arbitrum docs", href: "https://docs.arbitrum.io", Icon: BookOpen },
];

const footerFacts = [
  "Arbitrum Sepolia · chain 421614",
  "Testnet only — never use real funds",
  "One fixed token per deployment",
];

function SiteFooter() {
  return (
    <footer className="relative w-full overflow-hidden border-t border-[var(--home-line)] bg-[var(--home-bg)] text-[var(--home-fg)]">
      <div className="w-full px-[clamp(16px,2.2vw,32px)] pt-[clamp(32px,4vw,56px)]">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="text-[18px] font-semibold text-[var(--home-accent)]">© 2026 TRUSTFLOW LLC</p>
            <div className="mt-12 flex gap-3">
              {footerSocial.map(({ label, hint, href, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={label}
                  className="group relative inline-flex size-11 items-center justify-center rounded-[10px] border border-[var(--home-line)] text-[var(--home-fg)] transition-colors hover:border-[var(--home-accent)] hover:bg-[var(--home-tint)] hover:text-[var(--home-accent)]"
                >
                  <Icon
                    aria-hidden
                    className="size-[18px] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"
                  />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bottom-[calc(100%+8px)] left-0 z-10 translate-y-1 whitespace-nowrap rounded-md border border-[var(--home-line)] bg-[var(--home-panel)] px-2.5 py-1.5 text-[14px] font-semibold text-[var(--home-fg)] opacity-0 shadow-lg transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                  >
                    {hint}
                  </span>
                </a>
              ))}
            </div>
            <p className="mt-6 text-[19px] leading-7 text-[var(--home-muted)]">
              Milestone escrow for independent work
            </p>
            <p className="text-[19px] leading-7 text-[var(--home-muted)]">
              Part of the <span className="font-semibold text-[var(--home-fg)]">TRUSTFLOW</span> testnet
              prototype
            </p>
          </div>

          <nav aria-label="Footer" className="border-t border-[var(--home-line)] pt-4">
            <h2 className="text-[19px] font-medium text-[var(--home-accent)]">Our Product</h2>
            <ul className="mt-5 space-y-4">
              {footerLinks.map((l) => (
                <li key={l.label}>
                  <a
                    href={l.href}
                    className="text-[21px] text-[var(--home-fg)] transition-colors hover:text-[var(--home-accent)]"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="border-t border-[var(--home-line)] pt-4">
            <h2 className="text-[19px] font-medium text-[var(--home-accent)]">Network</h2>
            <ul className="mt-5 space-y-4">
              {footerFacts.map((fact) => (
                <li key={fact} className="text-[21px] text-[var(--home-fg)]">
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-[clamp(32px,5vw,72px)] px-[clamp(16px,2.2vw,32px)]">
        <svg
          viewBox="0 0 1000 185"
          role="presentation"
          aria-hidden="true"
          className="w-full opacity-50 transition-[opacity,filter,transform] duration-500 ease-out hover:-translate-y-1 hover:opacity-100 hover:drop-shadow-[0_0_48px_rgba(45,212,191,0.35)]"
        >
          <defs>
            <linearGradient id="footer-word" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#0f766e" />
              <stop offset="0.46" stopColor="#2dd4bf" />
              <stop offset="1" stopColor="#fbbf24" />
            </linearGradient>
          </defs>
          <text
            x="500"
            y="158"
            textAnchor="middle"
            textLength="1000"
            lengthAdjust="spacingAndGlyphs"
            fontFamily="Anton, Impact, 'Arial Narrow', sans-serif"
            fontSize="180"
            fill="url(#footer-word)"
          >
            TRUSTFLOW
          </text>
        </svg>
      </div>
    </footer>
  );
}
