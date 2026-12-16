import type {
  ChatMessage,
  ChatRequestAction,
  ChatRequestInbox,
  DealState,
  DealTerms,
  MessagingErrors,
  Role,
} from "@/lib/messaging";

type ApiBody = {
  error?: unknown;
  errors?: unknown;
  request?: unknown;
  message?: unknown;
  messages?: unknown;
  deal?: unknown;
  role?: unknown;
  agreed?: unknown;
  conversationId?: unknown;
  hasMore?: unknown;
  unseen?: unknown;
  latest?: unknown;
};

async function readJson(response: Response): Promise<ApiBody> {
  try {
    return (await response.json()) as ApiBody;
  } catch {
    return {};
  }
}

function apiError(body: ApiBody, fallback: string) {
  return typeof body.error === "string" && body.error ? body.error : fallback;
}

function readErrors(value: unknown): MessagingErrors | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const errors: MessagingErrors = {};
  for (const [field, message] of Object.entries(value)) {
    if (typeof message === "string" && message) errors[field] = message;
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

function readId(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string"
    ? value.id
    : undefined;
}

export type SendChatRequestResult =
  | { ok: true; id: string }
  | { ok: false; message: string; errors?: MessagingErrors };

export async function sendChatRequest(input: {
  freelancerUsername: string;
  title: string;
  description: string;
  initialMessage: string;
}): Promise<SendChatRequestResult> {
  const response = await fetch("/api/chat-requests", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  const body = await readJson(response);
  const id = readId(body.request);
  if (response.ok && id) return { ok: true, id };
  return {
    ok: false,
    message: apiError(body, "The chat request could not be sent. Try again."),
    errors: readErrors(body.errors),
  };
}

export type RespondResult =
  | { ok: true; conversationId: string | null }
  | { ok: false; message: string };

export async function respondToChatRequest(
  id: string,
  action: ChatRequestAction,
): Promise<RespondResult> {
  const response = await fetch(`/api/chat-requests/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action }),
    cache: "no-store",
  });
  const body = await readJson(response);
  if (!response.ok) {
    return {
      ok: false,
      message: apiError(body, "The request could not be updated. Try again."),
    };
  }
  return {
    ok: true,
    conversationId:
      typeof body.conversationId === "string" ? body.conversationId : null,
  };
}

export type SimpleResult = { ok: true } | { ok: false; message: string };

export const CHAT_REQUEST_INBOX_KEY = ["chat-request-inbox"] as const;

/** Unseen pending chat requests for the freelancer bell and popup. */
export async function fetchChatRequestInbox(): Promise<ChatRequestInbox> {
  const response = await fetch("/api/chat-requests/inbox", {
    cache: "no-store",
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(apiError(body, "Chat requests could not be loaded."));
  }
  if (
    typeof body.unseen !== "number" ||
    !Number.isSafeInteger(body.unseen) ||
    body.unseen < 0
  ) {
    throw new Error("Chat requests could not be loaded.");
  }
  const unseen = body.unseen;
  const latest = body.latest;

  if (latest === null || latest === undefined) {
    if (unseen > 0) throw new Error("Chat requests could not be loaded.");
    return { unseen, latest: null };
  }
  if (
    typeof latest !== "object" ||
    typeof (latest as { id?: unknown }).id !== "string"
  ) {
    throw new Error("Chat requests could not be loaded.");
  }

  const value = latest as Record<string, unknown>;
  const text = (key: string) =>
    typeof value[key] === "string" ? (value[key] as string) : "";
  return {
    unseen,
    latest: {
      id: value.id as string,
      clientName: text("clientName"),
      clientUsername: text("clientUsername"),
      clientAvatarUrl: text("clientAvatarUrl"),
      title: text("title"),
      description: text("description"),
      initialMessage: text("initialMessage"),
      createdAt: text("createdAt"),
    },
  };
}

/** Marks every pending request as read once the freelancer opens the list. */
export async function markChatRequestsSeen(): Promise<boolean> {
  const response = await fetch("/api/chat-requests/inbox", {
    method: "POST",
    cache: "no-store",
  });
  return response.ok;
}

export type PostMessageResult =
  | { ok: true; message?: ChatMessage }
  | { ok: false; message: string };

export async function postMessage(
  conversationId: string,
  text: string,
): Promise<PostMessageResult> {
  const response = await fetch(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: text }),
      cache: "no-store",
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    return {
      ok: false,
      message: apiError(body, "The message could not be sent. Try again."),
    };
  }
  return {
    ok: true,
    message:
      typeof body.message === "object" && body.message !== null
        ? (body.message as ChatMessage)
        : undefined,
  };
}

export type DealResult =
  | { ok: true; deal: DealState; agreed: boolean }
  | { ok: false; message: string; errors?: MessagingErrors };

export async function submitDeal(
  conversationId: string,
  terms: DealTerms,
): Promise<DealResult> {
  const response = await fetch(
    `/api/conversations/${encodeURIComponent(conversationId)}/deal`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(terms),
      cache: "no-store",
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    return {
      ok: false,
      message: apiError(body, "The proposal could not be saved. Try again."),
      errors: readErrors(body.errors),
    };
  }
  return {
    ok: true,
    deal: body.deal as DealState,
    agreed: false,
  };
}

export async function confirmDeal(conversationId: string): Promise<DealResult> {
  const response = await fetch(
    `/api/conversations/${encodeURIComponent(conversationId)}/deal/confirm`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
      cache: "no-store",
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    return {
      ok: false,
      message: apiError(body, "The agreement could not be confirmed. Try again."),
    };
  }
  return {
    ok: true,
    deal: body.deal as DealState,
    agreed: body.agreed === true,
  };
}

export async function linkConversationEscrow(
  conversationId: string,
  escrowId: string,
  txHash: string,
): Promise<SimpleResult> {
  const response = await fetch(
    `/api/conversations/${encodeURIComponent(conversationId)}/escrow`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ escrowId, txHash }),
      cache: "no-store",
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    return {
      ok: false,
      message: apiError(body, "The escrow could not be linked yet."),
    };
  }
  return { ok: true };
}

export type PollResult = {
  messages: ChatMessage[];
  deal: DealState | null;
  role: Role;
  hasMore: boolean;
};

export async function fetchMessages(
  conversationId: string,
  options: { after?: string; before?: string } = {},
): Promise<PollResult | null> {
  const params = new URLSearchParams();
  if (options.after) params.set("after", options.after);
  if (options.before) params.set("before", options.before);
  const query = params.size > 0 ? `?${params.toString()}` : "";
  const response = await fetch(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages${query}`,
    { cache: "no-store" },
  );
  if (!response.ok) return null;
  const body = await readJson(response);
  return {
    messages: Array.isArray(body.messages) ? (body.messages as ChatMessage[]) : [],
    deal: (body.deal as DealState | null) ?? null,
    role: body.role === "freelancer" ? "freelancer" : "client",
    hasMore: body.hasMore === true,
  };
}
