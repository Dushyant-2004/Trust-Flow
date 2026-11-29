import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CircleDollarSign,
  FileCheck2,
  LockKeyhole,
  Shield,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { SiteShell } from "@/components/layout/site-shell";
import { MotionReveal } from "@/components/motion/motion-reveal";

const steps = [
  {
    number: "01",
    title: "Agree on the work",
    description:
      "Set clear deliverables, amounts, and deadlines together before work begins.",
    icon: FileCheck2,
  },
  {
    number: "02",
    title: "Fund the milestones",
    description:
      "The client funds the agreed milestones into escrow. Funds are only represented in this UI preview.",
    icon: LockKeyhole,
  },
  {
    number: "03",
    title: "Review and release",
    description:
      "Review each delivery against the agreement and approve work milestone by milestone.",
    icon: BadgeCheck,
  },
];

const features = [
  {
    title: "Milestone clarity",
    description:
      "Keep scope, deadlines, and payment amounts visible in one shared agreement.",
    icon: FileCheck2,
  },
  {
    title: "A calmer review flow",
    description:
      "Give both sides a clear place to track submitted work and pending reviews.",
    icon: CircleDollarSign,
  },
  {
    title: "Built for collaboration",
    description:
      "Bring clients and independent talent onto the same page from day one.",
    icon: UsersRound,
  },
];

export function LandingPage() {
  return (
    <SiteShell>
      <main>
        <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-24 pt-16 sm:px-8 sm:pt-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pb-32 lg:pt-28">
          <div className="pointer-events-none absolute -left-40 top-10 size-96 rounded-full bg-indigo-500/[0.08] blur-3xl" />
          <MotionReveal className="relative">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-300/15 bg-indigo-400/[0.08] px-3 py-1.5 text-xs font-medium text-indigo-200">
              <Sparkles aria-hidden="true" className="size-3.5" />
              A clearer way to work together
            </div>
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.08] tracking-[-0.045em] text-white sm:text-6xl lg:text-7xl">
              Good work deserves{" "}
              <span className="bg-gradient-to-r from-blue-300 via-indigo-300 to-violet-300 bg-clip-text text-transparent">
                clear terms.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
              TRUSTFLOW helps freelancers and clients agree on milestones,
              track progress, and make payment expectations clear from the
              start.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-indigo-400 px-5 text-sm font-semibold text-slate-950 shadow-lg shadow-indigo-950/25 transition hover:bg-indigo-300"
                href="/create-escrow"
              >
                Create escrow <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-5 text-sm font-medium text-white transition hover:bg-white/[0.08]"
                href="/dashboard"
              >
                Explore dashboard <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            <p className="mt-5 text-xs text-slate-500">
              UI preview only. No funds are deposited, locked, or paid.
            </p>
            <a
              className="mt-10 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
              href="#how-it-works"
            >
              See how it works <ArrowDown aria-hidden="true" className="size-4" />
            </a>
          </MotionReveal>

          <MotionReveal
            className="relative mx-auto w-full max-w-[500px]"
            transition={{ duration: 0.6, delay: 0.12, ease: "easeOut" }}
          >
            <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-indigo-500/[0.08] via-transparent to-violet-500/[0.08] blur-2xl" />
            <div className="surface-card relative overflow-hidden rounded-3xl p-5 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    PROJECT PREVIEW
                  </p>
                  <h2 className="mt-2 text-lg font-semibold text-white">
                    Brand identity refresh
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Atlas Studio <span className="px-1 text-slate-600">/</span>{" "}
                    Mira Chen
                  </p>
                </div>
                <span className="rounded-full border border-blue-300/15 bg-blue-400/10 px-2.5 py-1 text-[11px] font-medium text-blue-200">
                  UI sample
                </span>
              </div>
              <div className="mt-7 rounded-2xl border border-white/[0.07] bg-slate-950/30 p-5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400">Agreed project value</p>
                    <p className="mt-1 text-3xl font-semibold tracking-tight text-white">
                      $8,400{" "}
                      <span className="text-sm font-medium text-slate-400">
                        USDC
                      </span>
                    </p>
                  </div>
                  <span className="text-xs text-slate-400">Milestone 3 of 4</span>
                </div>
                <div
                  aria-label="Milestone progress preview: 60 percent"
                  className="mt-5 h-2 overflow-hidden rounded-full bg-white/[0.07]"
                  role="img"
                >
                  <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-blue-400 to-violet-400" />
                </div>
                <div className="mt-5 grid grid-cols-4 gap-2">
                  {["Brief", "Logo", "Identity", "Handoff"].map((item, index) => (
                    <div className="min-w-0" key={item}>
                      <div
                        className={`mb-2 flex size-6 items-center justify-center rounded-full text-[10px] ${
                          index < 2
                            ? "bg-indigo-400/15 text-indigo-200"
                            : index === 2
                              ? "bg-violet-400/15 text-violet-200 ring-1 ring-violet-300/25"
                              : "bg-white/[0.06] text-slate-500"
                        }`}
                      >
                        {index < 2 ? (
                          <Check aria-hidden="true" className="size-3.5" />
                        ) : (
                          `0${index + 1}`
                        )}
                      </div>
                      <p className="truncate text-[10px] text-slate-400">{item}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-violet-300/10 bg-violet-400/[0.06] p-3.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-400/10 text-violet-200">
                  <Shield aria-hidden="true" className="size-4" />
                </span>
                <p className="text-xs leading-5 text-slate-300">
                  A shared project view keeps deliverables and approvals in
                  focus.
                </p>
              </div>
              <p className="mt-4 text-center text-[10px] text-slate-500">
                Illustrative preview · not connected to a blockchain
              </p>
            </div>
          </MotionReveal>
        </section>

        <section className="border-y border-white/[0.06] bg-white/[0.018]">
          <div className="mx-auto grid max-w-7xl gap-5 px-5 py-8 sm:grid-cols-3 sm:px-8">
            {[
              ["Clear scope", "Agree on deliverables before work begins"],
              ["Visible progress", "Know what is submitted and what comes next"],
              ["Shared expectations", "Keep both sides aligned at every step"],
            ].map(([title, description]) => (
              <div className="flex items-start gap-3" key={title}>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-400/10 text-indigo-200">
                  <Check aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{title}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-28"
          id="how-it-works"
        >
          <div className="max-w-2xl">
            <p className="eyebrow">A better project rhythm</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              From agreement to approval, clearly.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-400">
              A simple milestone structure helps everyone know what is
              expected, and when.
            </p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map(({ number, title, description, icon: Icon }) => (
              <MotionReveal
                className="surface-card rounded-2xl p-6 sm:p-7"
                key={number}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-indigo-400/10 text-indigo-200">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {number}
                  </span>
                </div>
                <h3 className="mt-7 text-lg font-semibold text-white">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-400">
                  {description}
                </p>
              </MotionReveal>
            ))}
          </div>
        </section>

        <section
          className="border-y border-white/[0.06] bg-[#111a31]/70"
          id="benefits"
        >
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-24 sm:px-8 md:grid-cols-2 md:gap-16">
            <div>
              <p className="eyebrow">For clients</p>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white">
                Know what you are approving.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-slate-400">
                Keep the agreed scope and each delivery together, so reviews
                feel deliberate instead of uncertain.
              </p>
              <ul className="mt-7 grid gap-3 text-sm text-slate-300">
                {[
                  "Define deliverables and deadlines up front",
                  "Review work one milestone at a time",
                  "Keep project context easy to find",
                ].map((item) => (
                  <li className="flex items-center gap-3" key={item}>
                    <Check aria-hidden="true" className="size-4 text-indigo-300" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="eyebrow">For freelancers</p>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white">
                Make the next step visible.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-slate-400">
                Start with aligned expectations and show clients exactly what
                each stage includes.
              </p>
              <ul className="mt-7 grid gap-3 text-sm text-slate-300">
                {[
                  "Break a project into manageable stages",
                  "Share progress and delivery context",
                  "Reduce ambiguity around review and sign-off",
                ].map((item) => (
                  <li className="flex items-center gap-3" key={item}>
                    <Check aria-hidden="true" className="size-4 text-violet-300" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-28" id="features">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">Thoughtful by design</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              The details that keep work moving.
            </h2>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {features.map(({ title, description, icon: Icon }) => (
              <article className="surface-subtle rounded-2xl p-6" key={title}>
                <span className="flex size-10 items-center justify-center rounded-xl bg-violet-400/10 text-violet-200">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="mt-5 text-base font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-24 sm:px-8 sm:pb-28">
          <div className="relative overflow-hidden rounded-3xl border border-indigo-300/15 bg-gradient-to-br from-indigo-500/[0.14] via-[#18213b] to-violet-500/[0.1] px-6 py-12 sm:px-12 sm:py-14">
            <div className="pointer-events-none absolute -right-12 -top-24 size-72 rounded-full bg-indigo-400/[0.09] blur-3xl" />
            <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
              <div className="max-w-xl">
                <p className="eyebrow">Start with clarity</p>
                <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white">
                  Better agreements make better work.
                </h2>
                <p className="mt-3 text-sm leading-6 text-slate-300">
                  Explore the preview and see how a milestone-first workflow
                  could feel.
                </p>
              </div>
              <Link
                className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-slate-950 transition hover:bg-indigo-100"
                href="/create-escrow"
              >
                Create escrow <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-400/10 text-indigo-200">
              <Shield aria-hidden="true" className="size-4" />
            </span>
            <span className="text-xs text-slate-400">
              TRUSTFLOW · UI preview only. No actual payments are made.
            </span>
          </div>
          <div className="flex gap-5 text-xs text-slate-400">
            <Link className="hover:text-white" href="/dashboard">Dashboard</Link>
            <Link className="hover:text-white" href="/create-escrow">Create escrow</Link>
            <a className="hover:text-white" href="#how-it-works">How it works</a>
          </div>
        </div>
      </footer>
    </SiteShell>
  );
}
