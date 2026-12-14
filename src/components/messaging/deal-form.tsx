"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CalendarClock, Loader2, Plus, Trash2 } from "lucide-react";
import {
  DEAL_CURRENCY,
  MAX_DEAL_MILESTONES,
  dateInputToIso,
  toDateInputValue,
  validateDealTerms,
  type DealState,
  type DealTerms,
  type MessagingErrors,
} from "@/lib/messaging";
import { submitDeal } from "@/lib/messaging-client";
import { cn } from "@/lib/utils";

type MilestoneDraft = {
  id: number;
  title: string;
  description: string;
  amount: string;
  deadline: string;
};

const inputClass =
  "w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none disabled:opacity-60";
const invalidClass = "border-rose-300/60";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.1em] text-tf-muted";

function toDraft(initial: DealTerms | null) {
  const milestones: MilestoneDraft[] = initial
    ? initial.milestones.map((milestone, index) => ({
        id: index + 1,
        title: milestone.title,
        description: milestone.description,
        amount: milestone.amount,
        deadline: toDateInputValue(milestone.deadline),
      }))
    : [{ id: 1, title: "", description: "", amount: "", deadline: "" }];
  return {
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    budget: initial?.budget ?? "",
    deadline: initial ? toDateInputValue(initial.deadline) : "",
    milestones,
  };
}

export function DealForm({
  conversationId,
  initial,
  isCounter,
  onCancel,
  onSaved,
}: {
  conversationId: string;
  initial: DealTerms | null;
  isCounter: boolean;
  onCancel: () => void;
  onSaved: (deal: DealState) => void;
}) {
  const draft = useMemo(() => toDraft(initial), [initial]);
  const [values, setValues] = useState({
    title: draft.title,
    description: draft.description,
    budget: draft.budget,
    deadline: draft.deadline,
  });
  const [milestones, setMilestones] = useState<MilestoneDraft[]>(draft.milestones);
  const [nextId, setNextId] = useState(draft.milestones.length + 1);
  const [errors, setErrors] = useState<MessagingErrors>({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);

  const updateMilestone = (
    id: number,
    key: keyof Omit<MilestoneDraft, "id">,
    value: string,
  ) => {
    setMilestones((current) =>
      current.map((milestone) =>
        milestone.id === id ? { ...milestone, [key]: value } : milestone,
      ),
    );
    setErrors({});
  };

  const total = milestones.reduce((sum, milestone) => {
    const amount = Number(milestone.amount);
    return Number.isFinite(amount) && amount > 0 ? sum + amount : sum;
  }, 0);
  const budgetNumber = Number(values.budget);
  const totalMatches =
    values.budget.trim() !== "" &&
    Number.isFinite(budgetNumber) &&
    Math.abs(total - budgetNumber) < 0.000001;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBanner("");
    setErrors({});

    const validated = validateDealTerms({
      title: values.title,
      description: values.description,
      budget: values.budget,
      currency: DEAL_CURRENCY,
      deadline: dateInputToIso(values.deadline),
      milestones: milestones.map((milestone) => ({
        title: milestone.title,
        description: milestone.description,
        amount: milestone.amount,
        deadline: dateInputToIso(milestone.deadline),
      })),
    });
    if (!validated.ok) {
      setErrors(validated.errors);
      setBanner("Check the highlighted fields and try again.");
      return;
    }

    setSaving(true);
    try {
      const result = await submitDeal(conversationId, validated.value);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setBanner(result.message);
        return;
      }
      onSaved(result.deal);
    } catch {
      setBanner("The proposal could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (key: string) => errors[key];

  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-tf-ink">
          {isCounter ? "Counteroffer" : "Propose a deal"}
        </h3>
        <button
          className="text-xs font-medium text-tf-muted transition hover:text-tf-ink"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
      </div>

      <label className="block">
        <span className={labelClass}>Project title</span>
        <input
          aria-invalid={Boolean(fieldError("title")) || undefined}
          className={cn(inputClass, "h-10", fieldError("title") && invalidClass)}
          disabled={saving}
          maxLength={120}
          onChange={(event) => setValues({ ...values, title: event.target.value })}
          value={values.title}
        />
        {fieldError("title") && (
          <span className="mt-1 block text-[11px] text-rose-300">{fieldError("title")}</span>
        )}
      </label>

      <label className="block">
        <span className={labelClass}>Project description</span>
        <textarea
          aria-invalid={Boolean(fieldError("description")) || undefined}
          className={cn(
            inputClass,
            "min-h-20 resize-y py-2 leading-6",
            fieldError("description") && invalidClass,
          )}
          disabled={saving}
          maxLength={2000}
          onChange={(event) => setValues({ ...values, description: event.target.value })}
          value={values.description}
        />
        {fieldError("description") && (
          <span className="mt-1 block text-[11px] text-rose-300">
            {fieldError("description")}
          </span>
        )}
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className={labelClass}>Budget (USDC)</span>
          <input
            aria-invalid={Boolean(fieldError("budget")) || undefined}
            className={cn(inputClass, "h-10", fieldError("budget") && invalidClass)}
            disabled={saving}
            inputMode="decimal"
            min={0}
            onChange={(event) => setValues({ ...values, budget: event.target.value })}
            step="any"
            type="number"
            value={values.budget}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Currency</span>
          <input
            className={cn(inputClass, "h-10 opacity-70")}
            disabled
            readOnly
            value={`${DEAL_CURRENCY} (fixed)`}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Project deadline</span>
          <input
            aria-invalid={Boolean(fieldError("deadline")) || undefined}
            className={cn(inputClass, "h-10", fieldError("deadline") && invalidClass)}
            disabled={saving}
            onChange={(event) => setValues({ ...values, deadline: event.target.value })}
            type="date"
            value={values.deadline}
          />
        </label>
      </div>
      {fieldError("budget") && (
        <p className="text-[11px] text-rose-300">{fieldError("budget")}</p>
      )}
      {fieldError("deadline") && (
        <p className="text-[11px] text-rose-300">{fieldError("deadline")}</p>
      )}

      <div className="space-y-3 border-t border-tf-ink/10 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-tf-muted">
            Milestones
          </p>
          <button
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-tf-ink/15 px-2.5 text-[11px] font-medium text-tf-ink transition hover:border-tf-ink/40 disabled:opacity-40"
            disabled={saving || milestones.length >= MAX_DEAL_MILESTONES}
            onClick={() => {
              setMilestones((current) => [
                ...current,
                { id: nextId, title: "", description: "", amount: "", deadline: "" },
              ]);
              setNextId((current) => current + 1);
            }}
            type="button"
          >
            <Plus aria-hidden="true" className="size-3" />
            Add ({milestones.length}/{MAX_DEAL_MILESTONES})
          </button>
        </div>

        {fieldError("milestones") && (
          <p className="text-[11px] text-rose-300">{fieldError("milestones")}</p>
        )}

        {milestones.map((milestone, index) => (
          <div
            className="space-y-2 rounded-xl border border-tf-ink/10 bg-tf-ink/[0.03] p-3"
            key={milestone.id}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold text-tf-ink/80">
                Milestone {index + 1}
              </p>
              <button
                aria-label={`Remove milestone ${index + 1}`}
                className="flex size-7 items-center justify-center rounded-lg text-tf-muted transition hover:bg-rose-300/10 hover:text-rose-200 disabled:opacity-30"
                disabled={saving || milestones.length === 1}
                onClick={() =>
                  setMilestones((current) =>
                    current.filter((item) => item.id !== milestone.id),
                  )
                }
                type="button"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-[1.2fr_0.6fr_0.8fr]">
              <input
                aria-label={`Milestone ${index + 1} title`}
                aria-invalid={
                  Boolean(fieldError(`milestones.${index}.title`)) || undefined
                }
                className={cn(inputClass, "h-9")}
                disabled={saving}
                maxLength={80}
                onChange={(event) =>
                  updateMilestone(milestone.id, "title", event.target.value)
                }
                placeholder="Title"
                value={milestone.title}
              />
              <input
                aria-label={`Milestone ${index + 1} amount`}
                aria-invalid={
                  Boolean(fieldError(`milestones.${index}.amount`)) || undefined
                }
                className={cn(inputClass, "h-9")}
                disabled={saving}
                inputMode="decimal"
                min={0}
                onChange={(event) =>
                  updateMilestone(milestone.id, "amount", event.target.value)
                }
                placeholder="USDC"
                step="any"
                type="number"
                value={milestone.amount}
              />
              <input
                aria-label={`Milestone ${index + 1} deadline`}
                aria-invalid={
                  Boolean(fieldError(`milestones.${index}.deadline`)) || undefined
                }
                className={cn(inputClass, "h-9")}
                disabled={saving}
                onChange={(event) =>
                  updateMilestone(milestone.id, "deadline", event.target.value)
                }
                type="date"
                value={milestone.deadline}
              />
            </div>
            <textarea
              aria-label={`Milestone ${index + 1} description`}
              aria-invalid={
                Boolean(fieldError(`milestones.${index}.description`)) || undefined
              }
              className={cn(inputClass, "min-h-14 resize-y py-2 text-xs leading-5")}
              disabled={saving}
              maxLength={400}
              onChange={(event) =>
                updateMilestone(milestone.id, "description", event.target.value)
              }
              placeholder="What will be delivered?"
              value={milestone.description}
            />
            {[
              fieldError(`milestones.${index}.title`),
              fieldError(`milestones.${index}.amount`),
              fieldError(`milestones.${index}.deadline`),
              fieldError(`milestones.${index}.description`),
            ].map((message) =>
              message ? (
                <p className="text-[11px] text-rose-300" key={message}>
                  {message}
                </p>
              ) : null,
            )}
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-tf-ink/10 px-3 py-2 text-[11px]">
          <CalendarClock aria-hidden="true" className="size-3.5 text-tf-muted" />
          <span className="text-tf-muted">Milestones total</span>
          <span
            className={cn(
              "font-semibold",
              totalMatches ? "text-emerald-300" : "text-amber-200",
            )}
          >
            {total.toLocaleString("en-US", { maximumFractionDigits: 6 })} USDC
          </span>
          <span className="text-tf-muted">of {values.budget || "0"} USDC budget</span>
        </div>
      </div>

      {banner && (
        <p
          className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-2.5 text-xs leading-5 text-rose-200"
          role="alert"
        >
          {banner}
        </p>
      )}

      <button
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-60"
        disabled={saving}
        type="submit"
      >
        {saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
        {saving
          ? "Saving…"
          : isCounter
            ? "Send counteroffer"
            : "Send proposal"}
      </button>
      <p className="text-[11px] leading-5 text-tf-muted">
        A new version resets both confirmations. No escrow is created here.
      </p>
    </form>
  );
}
