"use client";

import { useEffect, useRef } from "react";

const GIS_SRC = "https://accounts.google.com/gsi/client";

type CredentialResponse = { credential?: string };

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

    loadGis()
      .then(() => {
        if (cancelled || !container.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) credentialRef.current(response.credential);
          },
        });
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
    };
  }, [clientId]);

  if (!clientId) return null;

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
