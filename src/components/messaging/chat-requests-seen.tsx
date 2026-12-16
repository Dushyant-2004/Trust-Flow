"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CHAT_REQUEST_INBOX_KEY,
  markChatRequestsSeen,
} from "@/lib/messaging-client";

/**
 * Opening the requests list is the "read" event: it clears the bell and the
 * popup. The shell stays mounted across navigation, so the cached inbox is
 * invalidated here to update it immediately.
 */
export function ChatRequestsSeen() {
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void markChatRequestsSeen()
      .then((ok) => {
        if (!ok) {
          setFailed(true);
          return;
        }
        void queryClient.invalidateQueries({
          queryKey: CHAT_REQUEST_INBOX_KEY,
        });
      })
      .catch(() => setFailed(true));
  }, [queryClient]);

  return failed ? (
    <p className="mb-4 text-sm text-red-400" role="alert">
      Chat requests could not be marked as read. Refresh the page to try again.
    </p>
  ) : null;
}
