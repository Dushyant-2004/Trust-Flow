"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Loader2, MessageSquarePlus } from "lucide-react";
import { MAX_DEAL_DESCRIPTION, MAX_INITIAL_MESSAGE, type MessagingErrors } from "@/lib/messaging";
import { sendChatRequest } from "@/lib/messaging-client";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none disabled:opacity-60";
const invalidClass = "border-rose-300/60";

export function ChatRequestForm({
  freelancerTitle,
  freelancerUsername,
}: {
  freelancerTitle: string;
  freelancerUsername: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState({
    title: "",
    description: "",
    initialMessage: "",
  });
  const [errors, setErrors] = useState<MessagingErrors>({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (key: keyof typeof values, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBanner("");
    setErrors({});

    if (values.title.trim().length < 4) {
      setErrors({ title: "Add a project title between 4 and 120 characters." });
      return;
    }
    if (values.description.trim().length < 20) {
      setErrors({ description: "Describe the project in at least 20 characters." });
      return;
    }
    if (values.initialMessage.trim().length < 2) {
      setErrors({ initialMessage: "Write an opening message." });
      return;
    }

    setSaving(true);
    try {
      const result = await sendChatRequest({
        freelancerUsername,
        title: values.title,
        description: values.description,
        initialMessage: values.initialMessage,
      });
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setBanner(result.message);
        return;
      }
      router.push("/dashboard/messages?sent=1");
    } catch {
      setBanner("The chat request could not be sent. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (key: keyof typeof values) => errors[key];

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <div>
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
          href={`/dashboard/freelancers/${encodeURIComponent(freelancerUsername)}`}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to @{freelancerUsername}
        </Link>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
          Invite @{freelancerUsername} to chat
        </h2>
        <p className="mt-2 max-w-[62ch] text-sm leading-7 text-tf-muted">
          {freelancerTitle}. Introduce the work, then agree on budget and
          milestones together in a private conversation. Nothing is created
          on-chain until you both confirm the final deal.
        </p>
      </div>

      <form
        className="surface-card space-y-6 rounded-2xl p-5 sm:p-7"
        noValidate
        onSubmit={handleSubmit}
      >
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-tf-ink/85">
            Project title
          </span>
          <input
            aria-invalid={Boolean(fieldError("title")) || undefined}
            className={cn(inputClass, "h-11", fieldError("title") && invalidClass)}
            disabled={saving}
            maxLength={120}
            onChange={(event) => update("title", event.target.value)}
            placeholder="e.g. Brand identity refresh"
            value={values.title}
          />
          {fieldError("title") && (
            <span className="mt-1 block text-xs text-rose-300">{fieldError("title")}</span>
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
              "min-h-28 resize-y py-3 leading-6",
              fieldError("description") && invalidClass,
            )}
            disabled={saving}
            maxLength={MAX_DEAL_DESCRIPTION}
            onChange={(event) => update("description", event.target.value)}
            placeholder="Describe the scope, outcomes and context the freelancer needs."
            value={values.description}
          />
          {fieldError("description") && (
            <span className="mt-1 block text-xs text-rose-300">
              {fieldError("description")}
            </span>
          )}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-tf-ink/85">
            Opening message
          </span>
          <textarea
            aria-invalid={Boolean(fieldError("initialMessage")) || undefined}
            className={cn(
              inputClass,
              "min-h-28 resize-y py-3 leading-6",
              fieldError("initialMessage") && invalidClass,
            )}
            disabled={saving}
            maxLength={MAX_INITIAL_MESSAGE}
            onChange={(event) => update("initialMessage", event.target.value)}
            placeholder="Say hello, share your timeline and what you need from them first."
            value={values.initialMessage}
          />
          {fieldError("initialMessage") && (
            <span className="mt-1 block text-xs text-rose-300">
              {fieldError("initialMessage")}
            </span>
          )}
        </label>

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
              <MessageSquarePlus aria-hidden="true" className="size-4" />
            )}
            {saving ? "Sending request…" : "Send chat request"}
          </button>
          <Link
            className="inline-flex h-11 items-center rounded-xl border border-tf-ink/15 px-5 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
            href={`/dashboard/freelancers/${encodeURIComponent(freelancerUsername)}`}
          >
            Cancel
          </Link>
          <p className="text-xs leading-5 text-tf-muted">
            They must accept before either of you can message.
          </p>
        </div>
      </form>
    </div>
  );
}
