"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  FileCheck2,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

type DraftMilestone = {
  id: number;
  title: string;
  amount: string;
  deadline: string;
};

type DraftValues = {
  title: string;
  freelancerAddress: string;
  token: "USDC" | "ETH";
  totalAmount: string;
  description: string;
};

const emptyValues: DraftValues = {
  title: "",
  freelancerAddress: "",
  token: "USDC",
  totalAmount: "",
  description: "",
};

const initialMilestone: DraftMilestone = {
  id: 1,
  title: "",
  amount: "",
  deadline: "",
};

const addressPattern = "^0x[a-fA-F0-9]{40}$";
const amountFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CreateEscrowForm() {
  const [values, setValues] = useState(emptyValues);
  const [milestones, setMilestones] = useState([initialMilestone]);
  const [nextId, setNextId] = useState(2);
  const [step, setStep] = useState<"edit" | "review" | "ready">("edit");
  const [formError, setFormError] = useState("");

  const updateValue = <K extends keyof DraftValues>(
    key: K,
    value: DraftValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const updateMilestone = (
    id: number,
    key: keyof Omit<DraftMilestone, "id">,
    value: string,
  ) => {
    setMilestones((current) =>
      current.map((milestone) =>
        milestone.id === id ? { ...milestone, [key]: value } : milestone,
      ),
    );
  };

  const addMilestone = () => {
    setMilestones((current) => [
      ...current,
      { id: nextId, title: "", amount: "", deadline: "" },
    ]);
    setNextId((current) => current + 1);
  };

  const removeMilestone = (id: number) => {
    setMilestones((current) => current.filter((milestone) => milestone.id !== id));
  };

  const reviewDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const milestoneTotal = milestones.reduce(
      (total, milestone) => total + Number(milestone.amount),
      0,
    );
    const projectTotal = Number(values.totalAmount);

    if (Math.abs(milestoneTotal - projectTotal) > 0.009) {
      setFormError(
        `Milestone amounts total ${milestoneTotal.toFixed(2)} ${values.token}. Adjust them to match the project total.`,
      );
      return;
    }

    setFormError("");
    setStep("review");
  };

  const savePreview = () => {
    setStep("ready");
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
      <div>
        <div className="mb-5">
          <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
            <span className={step === "edit" ? "text-indigo-200" : ""}>
              1. Details
            </span>
            <span aria-hidden="true" className="text-slate-700">/</span>
            <span className={step !== "edit" ? "text-indigo-200" : ""}>
              2. Review preview
            </span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {step === "edit" && (
            <motion.form
              animate={{ opacity: 1, y: 0 }}
              className="surface-card space-y-6 rounded-2xl p-4 sm:p-6"
              exit={{ opacity: 0, y: -8 }}
              initial={{ opacity: 0, y: 8 }}
              key="edit"
              onSubmit={reviewDraft}
              transition={{ duration: 0.18 }}
            >
              <section className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Project details
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Outline the agreement you want to preview.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-2 sm:col-span-2">
                    <span className="text-xs font-medium text-slate-300">
                      Project title
                    </span>
                    <input
                      autoComplete="off"
                      className="h-11 rounded-xl border border-white/[0.09] bg-white/[0.025] px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40 focus:ring-2 focus:ring-indigo-400/10"
                      maxLength={100}
                      onChange={(event) => updateValue("title", event.target.value)}
                      placeholder="e.g. Brand identity refresh"
                      required
                      value={values.title}
                    />
                  </label>

                  <label className="grid gap-2 sm:col-span-2">
                    <span className="text-xs font-medium text-slate-300">
                      Freelancer wallet address
                    </span>
                    <input
                      autoComplete="off"
                      className="h-11 rounded-xl border border-white/[0.09] bg-white/[0.025] px-3 font-mono text-xs text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40 focus:ring-2 focus:ring-indigo-400/10"
                      maxLength={42}
                      onChange={(event) =>
                        updateValue("freelancerAddress", event.target.value)
                      }
                      pattern={addressPattern}
                      placeholder="0x..."
                      required
                      title="Enter a 42-character EVM-style address beginning with 0x."
                      value={values.freelancerAddress}
                    />
                    <span className="text-[10px] text-slate-500">
                      Address format is checked in the browser only; no wallet
                      lookup is performed.
                    </span>
                  </label>

                  <label className="grid gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Payment token
                    </span>
                    <select
                      className="h-11 rounded-xl border border-white/[0.09] bg-[#151e36] px-3 text-sm text-slate-100 outline-none focus:border-indigo-300/40"
                      onChange={(event) => {
                        const token = event.target.value;
                        if (token === "USDC" || token === "ETH") {
                          updateValue("token", token);
                        }
                      }}
                      value={values.token}
                    >
                      <option value="USDC">USDC</option>
                      <option value="ETH">ETH</option>
                    </select>
                  </label>

                  <label className="grid gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Total amount
                    </span>
                    <div className="relative">
                      <input
                        className="h-11 w-full rounded-xl border border-white/[0.09] bg-white/[0.025] px-3 pr-16 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40 focus:ring-2 focus:ring-indigo-400/10"
                        min="0.01"
                        onChange={(event) =>
                          updateValue("totalAmount", event.target.value)
                        }
                        placeholder="0.00"
                        required
                        step="0.01"
                        type="number"
                        value={values.totalAmount}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                        {values.token}
                      </span>
                    </div>
                  </label>

                  <label className="grid gap-2 sm:col-span-2">
                    <span className="text-xs font-medium text-slate-300">
                      Project description
                    </span>
                    <textarea
                      className="min-h-28 resize-y rounded-xl border border-white/[0.09] bg-white/[0.025] px-3 py-3 text-sm leading-6 text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40 focus:ring-2 focus:ring-indigo-400/10"
                      maxLength={1000}
                      onChange={(event) =>
                        updateValue("description", event.target.value)
                      }
                      placeholder="Describe the scope, outcomes, and any important context..."
                      required
                      value={values.description}
                    />
                  </label>
                </div>
              </section>

              <section className="border-t border-white/[0.07] pt-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Milestones
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Add a deliverable, amount, and deadline for each stage.
                    </p>
                  </div>
                  <button
                    className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-lg border border-white/10 px-3 text-xs font-medium text-slate-200 transition hover:bg-white/[0.05] sm:self-auto"
                    onClick={addMilestone}
                    type="button"
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    Add milestone
                  </button>
                </div>

                <div className="mt-4 grid gap-3">
                  {milestones.map((milestone, index) => (
                    <div
                      className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 sm:p-4"
                      key={milestone.id}
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-300">
                          Milestone {index + 1}
                        </p>
                        <button
                          aria-label={`Remove milestone ${index + 1}`}
                          className="flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-400/10 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-30"
                          disabled={milestones.length === 1}
                          onClick={() => removeMilestone(milestone.id)}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-[1fr_0.55fr_0.7fr]">
                        <label className="grid gap-1.5">
                          <span className="text-[10px] text-slate-500">
                            Deliverable
                          </span>
                          <input
                            className="h-10 min-w-0 rounded-lg border border-white/[0.08] bg-[#111a31] px-2.5 text-xs text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40"
                            maxLength={80}
                            onChange={(event) =>
                              updateMilestone(
                                milestone.id,
                                "title",
                                event.target.value,
                              )
                            }
                            placeholder="e.g. Initial concepts"
                            required
                            value={milestone.title}
                          />
                        </label>
                        <label className="grid gap-1.5">
                          <span className="text-[10px] text-slate-500">
                            Amount ({values.token})
                          </span>
                          <input
                            className="h-10 min-w-0 rounded-lg border border-white/[0.08] bg-[#111a31] px-2.5 text-xs text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40"
                            min="0.01"
                            onChange={(event) =>
                              updateMilestone(
                                milestone.id,
                                "amount",
                                event.target.value,
                              )
                            }
                            placeholder="0.00"
                            required
                            step="0.01"
                            type="number"
                            value={milestone.amount}
                          />
                        </label>
                        <label className="grid gap-1.5">
                          <span className="text-[10px] text-slate-500">
                            Deadline
                          </span>
                          <input
                            className="h-10 min-w-0 rounded-lg border border-white/[0.08] bg-[#111a31] px-2.5 text-xs text-white outline-none focus:border-indigo-300/40"
                            onChange={(event) =>
                              updateMilestone(
                                milestone.id,
                                "deadline",
                                event.target.value,
                              )
                            }
                            required
                            type="date"
                            value={milestone.deadline}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {formError && (
                <div
                  className="flex items-start gap-2 rounded-xl border border-rose-300/15 bg-rose-400/[0.06] px-3 py-2.5 text-xs leading-5 text-rose-100"
                  role="alert"
                >
                  <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  {formError}
                </div>
              )}

              <div className="flex flex-col-reverse justify-between gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:items-center">
                <p className="text-[10px] leading-5 text-slate-500">
                  This form only creates a local UI preview.
                </p>
                <Button
                  className="h-11 gap-2 rounded-xl px-5 text-sm font-semibold"
                  type="submit"
                >
                  Review details
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </motion.form>
          )}

          {step === "review" && (
            <motion.section
              animate={{ opacity: 1, y: 0 }}
              className="surface-card rounded-2xl p-4 sm:p-6"
              exit={{ opacity: 0, y: -8 }}
              initial={{ opacity: 0, y: 8 }}
              key="review"
              transition={{ duration: 0.18 }}
            >
              <div className="flex items-start gap-3 border-b border-white/[0.07] pb-5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-400/10 text-indigo-200">
                  <FileCheck2 aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Review your preview
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Confirm the details below. No transaction or escrow will be
                    created.
                  </p>
                </div>
              </div>

              <dl className="grid gap-x-6 gap-y-4 py-5 sm:grid-cols-2">
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                    Project title
                  </dt>
                  <dd className="mt-1.5 text-sm font-medium text-white">
                    {values.title}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                    Total project value
                  </dt>
                  <dd className="mt-1.5 text-sm font-medium text-white">
                    {amountFormatter.format(Number(values.totalAmount))}{" "}
                    {values.token}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                    Freelancer address
                  </dt>
                  <dd className="mt-1.5 break-all font-mono text-xs text-slate-300">
                    {values.freelancerAddress}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                    Description
                  </dt>
                  <dd className="mt-1.5 whitespace-pre-wrap text-xs leading-6 text-slate-300">
                    {values.description}
                  </dd>
                </div>
              </dl>

              <div className="border-t border-white/[0.07] pt-5">
                <h3 className="text-xs font-semibold text-white">
                  Milestones ({milestones.length})
                </h3>
                <div className="mt-3 divide-y divide-white/[0.06]">
                  {milestones.map((milestone, index) => (
                    <div
                      className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center"
                      key={milestone.id}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono text-[10px] text-slate-500">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <p className="text-xs font-medium text-slate-200">
                            {milestone.title}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-500">
                            Due {milestone.deadline}
                          </p>
                        </div>
                      </div>
                      <p className="pl-5 text-xs font-medium text-white sm:pl-0">
                        {amountFormatter.format(Number(milestone.amount))}{" "}
                        {values.token}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-3 text-[11px] leading-5 text-amber-100/80">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-200" />
                Preview only. This will not connect a wallet, create an escrow,
                or move any funds.
              </div>

              <div className="mt-5 flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
                <button
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
                  onClick={() => setStep("edit")}
                  type="button"
                >
                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                  Edit details
                </button>
                <Button
                  className="h-11 gap-2 rounded-xl px-5 text-sm font-semibold"
                  onClick={savePreview}
                  type="button"
                >
                  Finish preview
                  <Check aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </motion.section>
          )}

          {step === "ready" && (
            <motion.section
              animate={{ opacity: 1, y: 0 }}
              className="surface-card rounded-2xl px-6 py-12 text-center sm:px-10"
              initial={{ opacity: 0, y: 8 }}
              key="ready"
            >
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-300/10 text-emerald-200">
                <Check aria-hidden="true" className="size-7" />
              </span>
              <h2 className="mt-5 text-xl font-semibold text-white">
                Preview draft is ready
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-400">
                This is a temporary UI-only confirmation. Your details were not
                saved or sent, and no escrow or payment was created.
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <button
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-white/10 px-4 text-xs font-medium text-slate-200 hover:bg-white/[0.05]"
                  onClick={() => setStep("review")}
                  type="button"
                >
                  Return to review
                </button>
                <Link
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-400 px-4 text-xs font-semibold text-slate-950 transition hover:bg-indigo-300"
                  href="/dashboard"
                >
                  View sample dashboard
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>

      <aside className="space-y-4">
        <section className="surface-card rounded-2xl p-5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-violet-400/10 text-violet-200">
            <ShieldCheck aria-hidden="true" className="size-[18px]" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-white">
            Designed for clear agreements
          </h2>
          <p className="mt-2 text-xs leading-6 text-slate-400">
            Break a project into reviewable milestones and make deadlines and
            deliverables easy to understand.
          </p>
        </section>
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
          <h2 className="text-xs font-semibold text-slate-200">
            What this preview does
          </h2>
          <ul className="mt-3 grid gap-2.5 text-[11px] leading-5 text-slate-400">
            <li className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-indigo-200" />
              Validates the address format and amounts locally
            </li>
            <li className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-indigo-200" />
              Shows a review step before completion
            </li>
            <li className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-indigo-200" />
              Does not connect, persist, or transact
            </li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
