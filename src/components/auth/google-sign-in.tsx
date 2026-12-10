"use client";

import { useEffect, useRef } from "react";

const GIS_SRC = "https://accounts.google.com/gsi/client";

type CredentialResponse = { credential?: string };

type GoogleSignInRuntime = {
  clientId: string;
  onCredential?: (credential: string) => void;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: CredentialResponse) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              shape?: "rectangular" | "pill" | "circle" | "square";
            },
          ) => void;
        };
      };
    };
    __trustflowGoogleSignInRuntime?: GoogleSignInRuntime;
  }
}

let gisPromise: Promise<void> | undefined;

function loadGis() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();

  gisPromise ??= new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SRC}"]`,
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("load failed")));
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("load failed"));
    document.head.appendChild(script);
  });

  return gisPromise;
}

type GoogleSignInProps = {
  disabled?: boolean;
  onCredential: (credential: string) => void;
  onUnavailable?: () => void;
};

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24">
      <path
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9Z"
        fill="#4285F4"
      />
      <path
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z"
        fill="#34A853"
      />
      <path
        d="M5.4 14.4a7.2 7.2 0 0 1 0-4.6V6.7H1.4a12 12 0 0 0 0 10.8l4-3.1Z"
        fill="#FBBC05"
      />
      <path
        d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.7l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z"
        fill="#EA4335"
      />
    </svg>
  );
}

/**
 * Renders Google's own button and hands the signed ID token to the caller.
 * The token is verified on the server; nothing here is trusted as proof.
 */
export function GoogleSignIn({
  disabled,
  onCredential,
  onUnavailable,
}: GoogleSignInProps) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  const container = useRef<HTMLDivElement>(null);
  const credentialRef = useRef(onCredential);
  const unavailableRef = useRef(onUnavailable);

  useEffect(() => {
    credentialRef.current = onCredential;
    unavailableRef.current = onUnavailable;
  }, [onCredential, onUnavailable]);

  useEffect(() => {
    if (!clientId || !container.current) return;
    let cancelled = false;
    let runtime: GoogleSignInRuntime | undefined;
    const handleCredential = (credential: string) =>
      credentialRef.current(credential);

    loadGis()
      .then(() => {
        if (cancelled || !container.current || !window.google) return;

        runtime = window.__trustflowGoogleSignInRuntime;
        if (runtime && runtime.clientId !== clientId) {
          throw new Error("Google sign-in client ID changed; reload the page.");
        }

        if (!runtime) {
          runtime = { clientId, onCredential: handleCredential };
          window.__trustflowGoogleSignInRuntime = runtime;
          try {
            window.google.accounts.id.initialize({
              client_id: clientId,
              callback: (response) => {
                if (response.credential) {
                  window.__trustflowGoogleSignInRuntime?.onCredential?.(
                    response.credential,
                  );
                }
              },
            });
          } catch (error) {
            if (window.__trustflowGoogleSignInRuntime === runtime) {
              delete window.__trustflowGoogleSignInRuntime;
            }
            throw error;
          }
        } else {
          runtime.onCredential = handleCredential;
        }

        container.current.replaceChildren();
        window.google.accounts.id.renderButton(container.current, {
          theme: "filled_black",
          size: "large",
          text: "continue_with",
          shape: "pill",
        });
      })
      .catch(() => {
        if (!cancelled) unavailableRef.current?.();
      });

    return () => {
      cancelled = true;
      if (runtime?.onCredential === handleCredential) {
        runtime.onCredential = undefined;
      }
    };
  }, [clientId]);

  // Without a client ID Google's script cannot render, so show the button in a
  // disabled state rather than silently dropping it from the layout.
  if (!clientId) {
    return (
      <div className="space-y-1.5">
        <button
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] text-sm font-semibold text-tf-ink/70 md:h-12 md:text-[0.95rem]"
          disabled
          type="button"
        >
          <GoogleMark />
          Continue with Google
        </button>
        <p className="text-center text-xs leading-5 text-tf-muted">
          Google sign-in turns on once the client ID is configured.
        </p>
      </div>
    );
  }

  return (
    <div
      aria-disabled={disabled || undefined}
      className={`flex min-h-11 justify-center ${
        disabled ? "pointer-events-none opacity-50" : ""
      }`}
      ref={container}
    />
  );
}
