"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CalendarClock,
  Loader2,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import {
  INVITATION_CURRENCY,
  MAX_INVITATION_MILESTONES,
  validateInvitationInput,
  type InvitationErrors,
} from "@/lib/invitation";
import { sendInvitation } from "@/lib/invitation-client";
import { cn } from "@/lib/utils";

type DraftMilestone = {
  id: number;
  title: string;
  description: string;
  amount: string;
  deadline: string;
};

type DraftValues = {
  title: string;
  description: string;
  budget: string;
  deadline: string;
};

const inputClass =
  "w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none disabled:opacity-60";
const invalidClass = "border-rose-300/60";

/** Date-only inputs: the deadline covers the end of the chosen UTC day. */
function toIsoDay(localDate: string) {
  if (!localDate) return "";
  const date = new Date(`${localDate}T23:59:59.999Z`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}

export function InviteForm({
  freelancerTitle,
  freelancerUsername,
}: {
  freelancerTitle: string;
  freelancerUsername: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<DraftValues>({
    title: "",
    description: "",
    budget: "",
    deadline: "",
  });
  const [milestones, setMilestones] = useState<DraftMilestone[]>([
    { id: 1, title: "", description: "", amount: "", deadline: "" },
  ]);
  const [nextId, setNextId] = useState(2);
  const [errors, setErrors] = useState<InvitationErrors>({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);

  const update = <Key extends keyof DraftValues>(
    key: Key,
    value: DraftValues[Key],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    clearError(key);
  };

  const clearError = (field: string) => {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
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
    setErrors((current) => {
      const next = { ...current };
      for (const keyName of Object.keys(next)) {
        if (keyName.startsWith("milestones.")) delete next[keyName];
      }
      return next;
    });
  };

  const addMilestone = () => {
    if (milestones.length >= MAX_INVITATION_MILESTONES) return;
    setMilestones((current) => [
      ...current,
      { id: nextId, title: "", description: "", amount: "", deadline: "" },
    ]);
    setNextId((current) => current + 1);
  };

  const removeMilestone = (id: number) => {
    setMilestones((current) => current.filter((milestone) => milestone.id !== id));
  };

  const milestoneTotal = useMemo(
    () =>
      milestones.reduce((sum, milestone) => {
        const amount = Number(milestone.amount);
        return Number.isFinite(amount) && amount > 0 ? sum + amount : sum;
      }, 0),
    [milestones],
  );
  const budgetNumber = Number(values.budget);
  const totalMatches =
    values.budget.trim() !== "" &&
    Number.isFinite(budgetNumber) &&
    Math.abs(milestoneTotal - budgetNumber) < 0.000001;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBanner("");
    setErrors({});

    const validated = validateInvitationInput({
      freelancerUsername,
      title: values.title,
      description: values.description,
      budget: values.budget,
      currency: INVITATION_CURRENCY,
      deadline: toIsoDay(values.deadline),
      milestones: milestones.map((milestone) => ({
        title: milestone.title,
        description: milestone.description,
        amount: milestone.amount,
        deadline: toIsoDay(milestone.deadline),
      })),
    });

    if (!validated.ok) {
      setErrors(validated.errors);
      setBanner("Check the highlighted fields and try again.");
      return;
    }

    setSaving(true);
    try {
      const result = await sendInvitation(validated.value);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setBanner(result.message);
        return;
      }
      router.push(`/dashboard/invitations/${result.id}`);
    } catch {
      setBanner("The invitation could not be sent. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (key: string) => errors[key];

  return (
    <div className="mx-auto max-w-[920px] space-y-5">
      <div>
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
          href={`/dashboard/freelancers/${encodeURIComponent(freelancerUsername)}`}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to @{freelancerUsername}
        </Link>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
          Invite @{freelancerUsername} to a project
        </h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-7 text-tf-muted">
          {freelancerTitle}. Your verified client wallet is attached
          automatically. The freelancer reviews these terms before accepting.
        </p>
      </div>

      <form
        className="surface-card space-y-7 rounded-2xl p-5 sm:p-7"
        noValidate
        onSubmit={handleSubmit}
      >
        <section className="space-y-4">
          <h3 className="text-base font-semibold text-tf-ink">Project details</h3>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-tf-ink/85">
              Project title
            </span>
            <input
              aria-invalid={Boolean(fieldError("title")) || undefined}
              className={cn(
                inputClass,
                "h-11",
                fieldError("title") && invalidClass,
              )}
              disabled={saving}
              maxLength={120}
              onChange={(event) => update("title", event.target.value)}
              placeholder="e.g. Brand identity refresh"
              value={values.title}
            />
            {fieldError("title") && (
              <span className="mt-1 block text-xs text-rose-300">
                {fieldError("title")}
              </span>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-tf-ink/85">
              Project description
            </span>
            <textarea
              aria-invalid={Boolean(fieldError("description")) || undefined}
              className={cn(
                inputClass,
                "min-h-32 resize-y py-3 leading-6",
                fieldError("description") && invalidClass,
              )}
              disabled={saving}
              maxLength={2000}
              onChange={(event) => update("description", event.target.value)}
              placeholder="Describe the scope, outcomes, and context the freelancer needs."
              value={values.description}
            />
            {fieldError("description") && (
              <span className="mt-1 block text-xs text-rose-300">
                {fieldError("description")}
              </span>
            )}
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-tf-ink/85">
                Proposed budget
              </span>
              <span className="relative block">
                <input
                  aria-invalid={Boolean(fieldError("budget")) || undefined}
                  className={cn(
                    inputClass,
                    "h-11 pr-14",
                    fieldError("budget") && invalidClass,
                  )}
                  disabled={saving}
                  inputMode="decimal"
                  min={0}
                  onChange={(event) => update("budget", event.target.value)}
                  placeholder="0"
                  step="any"
                  type="number"
                  value={values.budget}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-tf-muted">
                  USDC
                </span>
              </span>
              {fieldError("budget") && (
                <span className="mt-1 block text-xs text-rose-300">
                  {fieldError("budget")}
                </span>
              )}
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-tf-ink/85">
                Currency
              </span>
              <input
                className={cn(inputClass, "h-11 opacity-70")}
                disabled
                readOnly
                value={`${INVITATION_CURRENCY} (fixed by escrow)`}
              />
              <span className="mt-1 block text-xs text-tf-muted">
                TRUSTFLOW escrows settle in USDC.
              </span>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-tf-ink/85">
                Project deadline
              </span>
              <input
                aria-invalid={Boolean(fieldError("deadline")) || undefined}
                className={cn(
                  inputClass,
                  "h-11",
                  fieldError("deadline") && invalidClass,
                )}
                disabled={saving}
                onChange={(event) => update("deadline", event.target.value)}
                type="date"
                value={values.deadline}
              />
              {fieldError("deadline") && (
                <span className="mt-1 block text-xs text-rose-300">
                  {fieldError("deadline")}
                </span>
              )}
            </label>
          </div>
        </section>

        <section className="border-t border-tf-ink/10 pt-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h3 className="text-base font-semibold text-tf-ink">Milestones</h3>
              <p className="mt-1 text-xs leading-5 text-tf-muted">
                Amounts must add up exactly to the proposed budget. Deadlines run
                in chronological order.
              </p>
            </div>
            <button
              className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-xl border border-tf-ink/15 px-3 text-xs font-medium text-tf-ink transition hover:border-tf-ink/40 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
              disabled={saving || milestones.length >= MAX_INVITATION_MILESTONES}
              onClick={addMilestone}
              type="button"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Add milestone ({milestones.length}/{MAX_INVITATION_MILESTONES})
            </button>
          </div>

          {fieldError("milestones") && (
            <p className="mt-3 text-xs text-rose-300">{fieldError("milestones")}</p>
          )}

          <div className="mt-4 grid gap-3">
            {milestones.map((milestone, index) => (
              <div
                className="rounded-xl border border-tf-ink/10 bg-tf-ink/[0.03] p-3 sm:p-4"
                key={milestone.id}
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs font-semibold text-tf-ink/85">
                    Milestone {index + 1}
                  </p>
                  <button
                    aria-label={`Remove milestone ${index + 1}`}
                    className="flex size-8 items-center justify-center rounded-lg text-tf-muted transition hover:bg-rose-300/10 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-30"
                    disabled={saving || milestones.length === 1}
                    onClick={() => removeMilestone(milestone.id)}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                </div>

                <div className="grid gap-3">
                  <div className="grid gap-3 sm:grid-cols-[1.2fr_0.6fr_0.8fr]">
                    <label className="block">
                      <span className="mb-1 block text-[11px] uppercase tracking-[0.1em] text-tf-muted">
                        Title
                      </span>
                      <input
                        aria-invalid={
                          Boolean(fieldError(`milestones.${index}.title`)) ||
                          undefined
                        }
                        className={cn(
                          inputClass,
                          "h-10",
                          fieldError(`milestones.${index}.title`) && invalidClass,
                        )}
                        disabled={saving}
                        maxLength={80}
                        onChange={(event) =>
                          updateMilestone(milestone.id, "title", event.target.value)
                        }
                        placeholder="e.g. Initial concepts"
                        value={milestone.title}
                      />
                      {fieldError(`milestones.${index}.title`) && (
                        <span className="mt-1 block text-[11px] text-rose-300">
                          {fieldError(`milestones.${index}.title`)}
                        </span>
                      )}
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-[11px] uppercase tracking-[0.1em] text-tf-muted">
                        Amount
                      </span>
                      <input
                        aria-invalid={
                          Boolean(fieldError(`milestones.${index}.amount`)) ||
                          undefined
                        }
                        className={cn(
                          inputClass,
                          "h-10",
                          fieldError(`milestones.${index}.amount`) && invalidClass,
                        )}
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
                      {fieldError(`milestones.${index}.amount`) && (
                        <span className="mt-1 block text-[11px] text-rose-300">
                          {fieldError(`milestones.${index}.amount`)}
                        </span>
                      )}
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-[11px] uppercase tracking-[0.1em] text-tf-muted">
                        Deadline
                      </span>
                      <input
                        aria-invalid={
                          Boolean(fieldError(`milestones.${index}.deadline`)) ||
                          undefined
                        }
                        className={cn(
                          inputClass,
                          "h-10",
                          fieldError(`milestones.${index}.deadline`) &&
                            invalidClass,
                        )}
                        disabled={saving}
                        onChange={(event) =>
                          updateMilestone(
                            milestone.id,
                            "deadline",
                            event.target.value,
                          )
                        }
                        type="date"
                        value={milestone.deadline}
                      />
                      {fieldError(`milestones.${index}.deadline`) && (
                        <span className="mt-1 block text-[11px] text-rose-300">
                          {fieldError(`milestones.${index}.deadline`)}
                        </span>
                      )}
                    </label>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[11px] uppercase tracking-[0.1em] text-tf-muted">
                      Description
                    </span>
                    <textarea
                      aria-invalid={
                        Boolean(fieldError(`milestones.${index}.description`)) ||
                        undefined
                      }
                      className={cn(
                        inputClass,
                        "min-h-16 resize-y py-2 leading-6",
                        fieldError(`milestones.${index}.description`) &&
                          invalidClass,
                      )}
                      disabled={saving}
                      maxLength={400}
                      onChange={(event) =>
                        updateMilestone(
                          milestone.id,
                          "description",
                          event.target.value,
                        )
                      }
                      placeholder="What will be delivered for this milestone?"
                      value={milestone.description}
                    />
                    {fieldError(`milestones.${index}.description`) && (
                      <span className="mt-1 block text-[11px] text-rose-300">
                        {fieldError(`milestones.${index}.description`)}
                      </span>
                    )}
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-tf-ink/10 px-3 py-2.5 text-xs">
            <CalendarClock aria-hidden="true" className="size-3.5 text-tf-muted" />
            <span className="text-tf-muted">Milestones total</span>
            <span
              className={cn(
                "font-semibold",
                totalMatches ? "text-emerald-300" : "text-amber-200",
              )}
            >
              {milestoneTotal.toLocaleString("en-US", {
                maximumFractionDigits: 6,
              })}{" "}
              {INVITATION_CURRENCY}
            </span>
            <span className="text-tf-muted">
              of {values.budget || "0"} USDC budget
            </span>
          </div>
        </section>

        {banner && (
          <p
            className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm leading-6 text-rose-200"
            role="alert"
          >
            {banner}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-tf-ink/10 pt-5">
          <button
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-5 text-sm font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-60"
            disabled={saving}
            type="submit"
          >
            {saving ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <Send aria-hidden="true" className="size-4" />
            )}
            {saving ? "Sending invitation…" : "Send invitation"}
          </button>
          <Link
            className="inline-flex h-11 items-center rounded-xl border border-tf-ink/15 px-5 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
            href={`/dashboard/freelancers/${encodeURIComponent(freelancerUsername)}`}
          >
            Cancel
          </Link>
          <p className="text-xs leading-5 text-tf-muted">
            Sending is off-chain. No escrow is created or funded yet.
          </p>
        </div>
      </form>
    </div>
  );
}
