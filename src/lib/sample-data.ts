export type MilestoneStatus =
  | "Completed"
  | "In progress"
  | "Awaiting approval"
  | "Upcoming";

export type EscrowMilestone = {
  title: string;
  amount: number;
  dueDate: string;
  status: MilestoneStatus;
  description: string;
};

export type EscrowProject = {
  id: string;
  title: string;
  client: string;
  freelancer: string;
  freelancerRole: string;
  freelancerInitials: string;
  amount: number;
  token: "USDC" | "ETH";
  progress: number;
  status: Exclude<MilestoneStatus, "Upcoming">;
  updatedAt: string;
  milestones: EscrowMilestone[];
};

export const previewProjects: EscrowProject[] = [
  {
    id: "brand-refresh",
    title: "Brand identity refresh",
    client: "Atlas Studio",
    freelancer: "Mira Chen",
    freelancerRole: "Brand designer",
    freelancerInitials: "MC",
    amount: 8400,
    token: "USDC",
    progress: 60,
    status: "In progress",
    updatedAt: "Updated 2 hours ago",
    milestones: [
      {
        title: "Creative direction",
        amount: 1680,
        dueDate: "Nov 18, 2026",
        status: "Completed",
        description: "Moodboards, visual references, and a concise design brief.",
      },
      {
        title: "Logo exploration",
        amount: 2520,
        dueDate: "Nov 25, 2026",
        status: "Completed",
        description: "Three distinct logo concepts with initial applications.",
      },
      {
        title: "Identity system",
        amount: 2520,
        dueDate: "Dec 2, 2026",
        status: "In progress",
        description: "Color, typography, and core brand usage guidelines.",
      },
      {
        title: "Asset handoff",
        amount: 1680,
        dueDate: "Dec 8, 2026",
        status: "Upcoming",
        description: "Final export package and source files.",
      },
    ],
  },
  {
    id: "saas-webflow",
    title: "SaaS marketing website",
    client: "Cirrus Labs",
    freelancer: "Noah Williams",
    freelancerRole: "Web developer",
    freelancerInitials: "NW",
    amount: 5600,
    token: "USDC",
    progress: 75,
    status: "Awaiting approval",
    updatedAt: "Updated yesterday",
    milestones: [
      {
        title: "Wireframes",
        amount: 1400,
        dueDate: "Nov 10, 2026",
        status: "Completed",
        description: "Responsive page structure and primary user journeys.",
      },
      {
        title: "Visual design",
        amount: 1960,
        dueDate: "Nov 20, 2026",
        status: "Completed",
        description: "High-fidelity desktop and mobile layouts.",
      },
      {
        title: "Frontend build",
        amount: 1680,
        dueDate: "Nov 29, 2026",
        status: "Awaiting approval",
        description: "Implemented marketing pages, ready for client review.",
      },
      {
        title: "Launch handoff",
        amount: 560,
        dueDate: "Dec 5, 2026",
        status: "Upcoming",
        description: "Final QA notes and handoff documentation.",
      },
    ],
  },
  {
    id: "product-ui",
    title: "Product UI audit",
    client: "Northstar Finance",
    freelancer: "Ava Patel",
    freelancerRole: "Product designer",
    freelancerInitials: "AP",
    amount: 4400,
    token: "USDC",
    progress: 100,
    status: "Completed",
    updatedAt: "Completed Nov 24",
    milestones: [
      {
        title: "Product walkthrough",
        amount: 1320,
        dueDate: "Nov 12, 2026",
        status: "Completed",
        description: "Audit of key screens and product flows.",
      },
      {
        title: "Findings report",
        amount: 1760,
        dueDate: "Nov 18, 2026",
        status: "Completed",
        description: "Prioritized usability and accessibility findings.",
      },
      {
        title: "Design recommendations",
        amount: 1320,
        dueDate: "Nov 24, 2026",
        status: "Completed",
        description: "Actionable recommendations with annotated examples.",
      },
    ],
  },
  {
    id: "launch-copy",
    title: "Product launch copy",
    client: "Fieldnote",
    freelancer: "Leo Martin",
    freelancerRole: "Copywriter",
    freelancerInitials: "LM",
    amount: 3200,
    token: "USDC",
    progress: 25,
    status: "In progress",
    updatedAt: "Updated 3 days ago",
    milestones: [
      {
        title: "Messaging workshop",
        amount: 800,
        dueDate: "Nov 26, 2026",
        status: "Completed",
        description: "Voice, audience, and launch messaging foundations.",
      },
      {
        title: "Landing page copy",
        amount: 1440,
        dueDate: "Dec 4, 2026",
        status: "In progress",
        description: "Hero, feature, and conversion-focused page copy.",
      },
      {
        title: "Launch email sequence",
        amount: 960,
        dueDate: "Dec 10, 2026",
        status: "Upcoming",
        description: "A short launch sequence for the product release.",
      },
    ],
  },
];

export const previewActivity = [
  {
    title: "Milestone submitted for review",
    detail: "Frontend build · Cirrus Labs",
    time: "1 hour ago",
    projectId: "saas-webflow",
    kind: "review",
  },
  {
    title: "Creative direction marked complete",
    detail: "Brand identity refresh · Atlas Studio",
    time: "Yesterday",
    projectId: "brand-refresh",
    kind: "complete",
  },
  {
    title: "Project preview created",
    detail: "Product UI audit · Northstar Finance",
    time: "Nov 24, 2026",
    projectId: "product-ui",
    kind: "created",
  },
  {
    title: "New milestone added",
    detail: "Product launch copy · Fieldnote",
    time: "Nov 22, 2026",
    projectId: "launch-copy",
    kind: "created",
  },
] as const;
