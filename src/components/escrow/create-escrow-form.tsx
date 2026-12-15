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
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { getAddress, isAddress, parseUnits } from "viem";
import { useAccount } from "wagmi";
import { Button } from "@/components/ui/button";
import { TransactionFeedback } from "@/components/web3/transaction-feedback";
import {
  buildEscrowMetadata,
  getMetadataProjectRef,
  getMetadataSharePath,
  publishEscrowMetadata,
  saveEscrowMetadata,
  type EscrowMetadata,
} from "@/lib/escrow-metadata";
import { getCreatedEscrowId } from "@/lib/web3/escrow-events";
import {
  dateInputToIso,
  toDateInputValue,
  type EscrowPrefill,
} from "@/lib/messaging";
import { linkConversationEscrow } from "@/lib/messaging-client";
import {
  trustflowContractAddress,
  trustflowContractError,
} from "@/lib/web3/trustflow-contract-config";
import { usePaymentToken, useTrustflowTransactions } from "@/lib/web3/use-trustflow-contract";

type DraftMilestone = {
  id: number;
  title: string;
  amount: string;
  deadline: string;
};

type DraftValues = {
  title: string;
  freelancerAddress: string;
  totalAmount: string;
  description: string;
};

const emptyValues: DraftValues = {
  title: "",
  freelancerAddress: "",
  totalAmount: "",
  description: "",
};

const initialMilestone: DraftMilestone = {
  id: 1,
  title: "",
  amount: "",
  deadline: "",
};

const maxMilestones = 20;
const addressPattern = "^0x[a-fA-F0-9]{40}$";
export function CreateEscrowForm({ prefill }: { prefill?: EscrowPrefill }) {
  const { address: walletAddress } = useAccount();
  const paymentToken = usePaymentToken();
  const transaction = useTrustflowTransactions();
  const [values, setValues] = useState<DraftValues>(() =>
    prefill
      ? {
          title: prefill.title,
          freelancerAddress: prefill.freelancerWallet,
          totalAmount: prefill.budget,
          description: prefill.description,
        }
      : emptyValues,
  );
  const [milestones, setMilestones] = useState<DraftMilestone[]>(() =>
    prefill
      ? prefill.milestones.map((milestone, index) => ({
          id: index + 1,
          title: milestone.title,
          amount: milestone.amount,
          deadline: toDateInputValue(milestone.deadline),
        }))
      : [initialMilestone],
  );
  const [nextId, setNextId] = useState(() => (prefill?.milestones.length ?? 0) + 1);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [formError, setFormError] = useState("");
  const [copied, setCopied] = useState(false);
  const [submittedMetadata, setSubmittedMetadata] =
    useState<EscrowMetadata | null>(null);
  const [linkState, setLinkState] = useState<
    "idle" | "linking" | "linked" | "failed"
  >(prefill?.alreadyLinked ? "linked" : "idle");
  const [linkError, setLinkError] = useState("");
  const linkStarted = useRef(false);

  const draftMetadata = useMemo(
    () =>
      buildEscrowMetadata({
        title: values.title,
        description: values.description,
        milestones: milestones.map(({ title, deadline }) => ({
          title,
          deadline,
        })),
      }),
    [values.title, values.description, milestones],
  );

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
    setFormError("");

    const tokenDecimals = paymentToken.decimals;
    if (tokenDecimals === undefined || !paymentToken.symbol) {
      setFormError("Payment token details are unavailable. Check the contract address and network.");
      return;
    }
    if (!values.title.trim() || !values.description.trim()) {
      setFormError("Enter a project title and description.");
      return;
    }
    if (milestones.length > maxMilestones) {
      setFormError(`An escrow can contain at most ${maxMilestones} milestones.`);
      return;
    }
    if (milestones.some((milestone) => !milestone.title.trim())) {
      setFormError("Enter a deliverable name for every milestone.");
      return;
    }
    if (!isAddress(values.freelancerAddress)) {
      setFormError("Enter a valid freelancer wallet address.");
      return;
    }
    if (walletAddress && getAddress(values.freelancerAddress) === walletAddress) {
      setFormError("The freelancer address must be different from your connected client wallet.");
      return;
    }

    try {
      const total = parseUnits(values.totalAmount, tokenDecimals);
      const milestoneAmounts = milestones.map((milestone) =>
        parseUnits(milestone.amount, tokenDecimals),
      );
      const milestoneTotal = milestoneAmounts.reduce(
        (sum, amount) => sum + amount,
        BigInt(0),
      );
      if (total <= BigInt(0) || milestoneAmounts.some((amount) => amount <= BigInt(0))) {
        setFormError("The project total and every milestone amount must be greater than zero.");
        return;
      }
      if (milestoneTotal !== total) {
        setFormError(
          `Milestone amounts must add up exactly to ${values.totalAmount} ${paymentToken.symbol}.`,
        );
        return;
      }

      let previousDeadline = 0;
      for (const milestone of milestones) {
        const deadline = new Date(dateInputToIso(milestone.deadline)).getTime();
        if (!Number.isFinite(deadline) || deadline <= Date.now()) {
          setFormError("Every milestone deadline must be in the future.");
          return;
        }
        if (deadline < previousDeadline) {
          setFormError("Milestone deadlines must be in chronological order.");
          return;
        }
        previousDeadline = deadline;
      }
    } catch {
      setFormError(`Enter valid amounts with no more than ${paymentToken.decimals} decimal places.`);
      return;
    }

    setStep("review");
  };

  const createOnChainEscrow = async () => {
    setFormError("");
    const tokenDecimals = paymentToken.decimals;
    if (tokenDecimals === undefined || !paymentToken.symbol) {
      setFormError("Payment token details are unavailable. Check the contract address and network.");
      return;
    }

    try {
      const projectRef = getMetadataProjectRef(draftMetadata);
      const milestoneInputs = milestones.map((milestone) => ({
        amount: parseUnits(milestone.amount, tokenDecimals),
        deadline: BigInt(
          Math.floor(new Date(dateInputToIso(milestone.deadline)).getTime() / 1000),
        ),
      }));

      setSubmittedMetadata(draftMetadata);
      await transaction.createEscrow(
        getAddress(values.freelancerAddress),
        projectRef,
        milestoneInputs,
      );
    } catch {
      setFormError("Review the project details and milestone values, then try again.");
    }
  };

  const createdEscrowId = useMemo(() => {
    if (
      !transaction.isConfirmed ||
      !transaction.receipt ||
      !trustflowContractAddress
    ) {
      return undefined;
    }
    return getCreatedEscrowId(
      transaction.receipt,
      trustflowContractAddress,
    );
  }, [transaction.isConfirmed, transaction.receipt]);

  useEffect(() => {
    if (!transaction.isConfirmed || createdEscrowId === undefined) return;
    if (!submittedMetadata) return;
    const projectRef = getMetadataProjectRef(submittedMetadata);
    saveEscrowMetadata(projectRef, submittedMetadata);
    void publishEscrowMetadata(projectRef, submittedMetadata);
  }, [transaction.isConfirmed, createdEscrowId, submittedMetadata]);

  // Link the confirmed escrow back to the negotiated conversation exactly once.
  useEffect(() => {
    if (!prefill || !transaction.isConfirmed || !transaction.hash) return;
    if (createdEscrowId === undefined || linkStarted.current) return;
    linkStarted.current = true;
    setLinkState("linking");
    let cancelled = false;
    linkConversationEscrow(
      prefill.conversationId,
      createdEscrowId.toString(),
      transaction.hash,
    )
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setLinkState("linked");
          return;
        }
        setLinkError(result.message);
        setLinkState("failed");
      })
      .catch(() => {
        if (!cancelled) setLinkState("failed");
      });
    return () => {
      cancelled = true;
    };
  }, [prefill, transaction.isConfirmed, transaction.hash, createdEscrowId]);

  const sharePath =
    createdEscrowId !== undefined && submittedMetadata
      ? getMetadataSharePath(createdEscrowId, submittedMetadata)
      : undefined;

  const copyShareLink = async () => {
    if (!sharePath) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${sharePath}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
      <div>
        {(trustflowContractError || !trustflowContractAddress) && (
          <div
            className="mb-5 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs leading-5 text-amber-100"
            role="alert"
          >
            {trustflowContractError ??
              "The deployed escrow address is not configured. Add NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS to .env.local and restart Next.js to enable on-chain creation."}
          </div>
        )}
        {paymentToken.isError && (
          <div
            className="mb-5 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-xs leading-5 text-rose-100"
            role="alert"
          >
            Could not read the payment token from the configured escrow
            contract. Verify the deployment address and Arbitrum Sepolia RPC.
          </div>
        )}
        {prefill && (
          <div className="mb-5 rounded-xl border border-indigo-300/25 bg-indigo-400/[0.08] p-3 text-xs leading-5 text-indigo-100">
            <p className="font-semibold">
              Imported from your confirmed agreement
            </p>
            <p className="mt-1 text-indigo-100/80">
              Wallet and terms are filled from the conversation with the
              freelancer. Review them, then create the escrow in your wallet.
              Nothing is funded automatically.
            </p>
            <Link
              className="mt-1.5 inline-flex items-center gap-1 font-semibold text-indigo-200 underline-offset-2 hover:underline"
              href={`/dashboard/messages/${prefill.conversationId}`}
            >
              Back to the conversation
            </Link>
            {prefill.alreadyLinked && (
              <p className="mt-1.5 font-medium text-amber-200">
                This deal is already linked to escrow #{prefill.linkedEscrowId}.
                Creating another one is not linked back.
              </p>
            )}
          </div>
        )}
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
                      readOnly={Boolean(prefill)}
                      required
                      title="Enter a 42-character EVM-style address beginning with 0x."
                      value={values.freelancerAddress}
                    />
                    <span className="text-[10px] text-slate-500">
                      {prefill
                        ? "Verified freelancer wallet from the accepted agreement."
                        : "Address format is checked in the browser only; no wallet lookup is performed."}
                    </span>
                  </label>

                  <div className="grid gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Contract payment token
                    </span>
                    <div className="flex h-11 items-center rounded-xl border border-white/[0.09] bg-white/[0.025] px-3 text-sm text-slate-100">
                      {paymentToken.isLoading
                        ? "Reading token from contract..."
                        : paymentToken.symbol ?? "Unavailable"}
                    </div>
                  </div>

                  <label className="grid gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Total amount
                    </span>
                    <div className="relative">
                      <input
                        className="h-11 w-full rounded-xl border border-white/[0.09] bg-white/[0.025] px-3 pr-16 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40 focus:ring-2 focus:ring-indigo-400/10"
                        min="0"
                        onChange={(event) =>
                          updateValue("totalAmount", event.target.value)
                        }
                        placeholder="0"
                        required
                        step="any"
                        type="number"
                        value={values.totalAmount}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                        {paymentToken.symbol ?? ""}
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
                    disabled={milestones.length >= maxMilestones}
                    onClick={addMilestone}
                    type="button"
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    Add milestone ({milestones.length}/{maxMilestones})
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
                            Amount ({paymentToken.symbol ?? "token"})
                          </span>
                          <input
                            className="h-10 min-w-0 rounded-lg border border-white/[0.08] bg-[#111a31] px-2.5 text-xs text-white outline-none placeholder:text-slate-600 focus:border-indigo-300/40"
                            min="0"
                            onChange={(event) =>
                              updateMilestone(
                                milestone.id,
                                "amount",
                                event.target.value,
                              )
                            }
                            placeholder="0"
                            required
                            step="any"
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
                  The transaction creates the on-chain agreement; funding is a separate step.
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

          {step === "review" &&
            !(transaction.isConfirmed && createdEscrowId !== undefined) && (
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
                    Review on-chain escrow
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Confirm the payment terms before creating the escrow on Arbitrum Sepolia.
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
                    {values.totalAmount} {paymentToken.symbol}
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
                        {milestone.amount} {paymentToken.symbol}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-3 text-[11px] leading-5 text-amber-100/80">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-200" />
                The contract stores a hash of the project brief, milestone
                amounts, and deadlines. The readable brief stays in this browser;
                after creation you can share a link that carries it to the
                freelancer without a backend.
              </div>

              <TransactionFeedback
                errorMessage={transaction.errorMessage}
                hash={transaction.hash}
                isConfirmed={transaction.isConfirmed}
                isConfirming={transaction.isConfirming}
                isReverted={transaction.isReverted}
                isWalletPending={transaction.isWalletPending}
              />
              {transaction.isConfirmed && createdEscrowId === undefined && (
                <p className="text-sm text-rose-200" role="alert">
                  The transaction is confirmed, but its escrow ID was not found
                  in the receipt. Use the transaction link to verify it.
                </p>
              )}

              <div className="mt-5 flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
                <button
                  disabled={transaction.isWalletPending || transaction.isConfirming}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
                  onClick={() => setStep("edit")}
                  type="button"
                >
                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                  Edit details
                </button>
                <Button
                  className="h-11 gap-2 rounded-xl px-5 text-sm font-semibold"
                  disabled={
                    !trustflowContractAddress ||
                    Boolean(trustflowContractError) ||
                    transaction.isWalletPending ||
                    transaction.isConfirming ||
                    transaction.isConfirmed
                  }
                  onClick={() => void createOnChainEscrow()}
                  type="button"
                >
                  {transaction.isConfirmed
                    ? "Escrow confirmed"
                    : transaction.isWalletPending
                    ? "Confirm in wallet..."
                    : transaction.isConfirming
                      ? "Waiting for confirmation..."
                      : "Create escrow"}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </motion.section>
          )}

          {step === "review" &&
            transaction.isConfirmed &&
            createdEscrowId !== undefined && (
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
                Escrow created on-chain
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-400">
                Escrow #{createdEscrowId?.toString()} is confirmed on Arbitrum
                Sepolia. It is not funded yet; approve the token and fund it from
                the escrow details page.
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-slate-500">
                Share the brief link so the freelancer sees the same title,
                scope, and milestone names. It opens the escrow with the brief
                attached; nothing extra is written on-chain.
              </p>
              <div className="mx-auto mt-5 max-w-xl text-left">
                <TransactionFeedback
                  errorMessage={transaction.errorMessage}
                  hash={transaction.hash}
                  isConfirmed={transaction.isConfirmed}
                  isConfirming={transaction.isConfirming}
                  isReverted={transaction.isReverted}
                  isWalletPending={transaction.isWalletPending}
                />
              </div>
              {prefill && (
                <div className="mx-auto mt-4 max-w-xl rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left text-xs leading-5">
                  {linkState === "linked" && (
                    <p className="text-emerald-200" role="status">
                      Linked to the conversation. Both participants now see the
                      escrow there.
                    </p>
                  )}
                  {linkState === "linking" && (
                    <p className="text-slate-300" role="status">
                      Linking the escrow to the conversation…
                    </p>
                  )}
                  {linkState === "failed" && (
                    <p className="text-amber-200" role="alert">
                      {linkError ||
                        "The escrow exists on-chain but could not be linked to the conversation yet. Reload the conversation and try again."}
                    </p>
                  )}
                  <Link
                    className="mt-1.5 inline-flex items-center gap-1 font-semibold text-indigo-200 underline-offset-2 hover:underline"
                    href={`/dashboard/messages/${prefill.conversationId}`}
                  >
                    Back to the conversation
                  </Link>
                </div>
              )}
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-400 px-4 text-xs font-semibold text-slate-950 transition hover:bg-indigo-300"
                  href={sharePath ?? (createdEscrowId ? `/escrow/${createdEscrowId}` : "/dashboard")}
                >
                  View escrow
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
                {sharePath && (
                  <button
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/10 px-4 text-xs font-medium text-slate-100 transition hover:bg-white/[0.05]"
                    onClick={() => void copyShareLink()}
                    type="button"
                  >
                    {copied ? "Link copied" : "Copy brief link"}
                  </button>
                )}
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
            What goes on-chain
          </h2>
          <ul className="mt-3 grid gap-2.5 text-[11px] leading-5 text-slate-400">
            <li className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-indigo-200" />
              Stores the client, freelancer, milestone amounts, deadlines, and project hash
            </li>
            <li className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-indigo-200" />
              Requires a separate token approval and funding transaction
            </li>
            <li className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-indigo-200" />
              Does not store human-readable project or deliverable descriptions
            </li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
