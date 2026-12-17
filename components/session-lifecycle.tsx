"use client";

import { useEffect, useRef } from "react";

const OAUTH_FLOW_KEY = "depw-oauth-flow";

/** Call before starting Google OAuth so unload handlers do not clear auth cookies. */
export const markOAuthFlow = () => {
  try {
    sessionStorage.setItem(OAUTH_FLOW_KEY, "1");
  } catch {
    // Ignore private-mode / storage failures.
  }
};

export const clearOAuthFlow = () => {
  try {
    sessionStorage.removeItem(OAUTH_FLOW_KEY);
  } catch {
    // Ignore.
  }
};

/**
 * Ends the Auth.js session when an authenticated page unloads (tab close / refresh).
 * Skips sign-in and in-flight OAuth so Google redirect cookies stay intact.
 */
export const SessionLifecycle = ({ enabled }: { enabled: boolean }) => {
  const csrfRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    clearOAuthFlow();

    let cancelled = false;

    const loadCsrf = async () => {
      try {
        const res = await fetch("/api/auth/csrf", { credentials: "same-origin" });
        if (!res.ok) return;
        const data = (await res.json()) as { csrfToken?: string };
        if (!cancelled && data.csrfToken) csrfRef.current = data.csrfToken;
      } catch {
        // Ignore — unload handler will no-op without a token.
      }
    };

    void loadCsrf();
    const refreshId = window.setInterval(() => void loadCsrf(), 10 * 60 * 1000);

    const endSession = () => {
      const path = window.location.pathname;
      if (path === "/signin" || path === "/" || path.startsWith("/api/auth")) {
        return;
      }
      try {
        if (sessionStorage.getItem(OAUTH_FLOW_KEY) === "1") return;
      } catch {
        // Continue with sign-out if storage is unavailable.
      }

      const csrfToken = csrfRef.current;
      if (!csrfToken) return;
      const body = new URLSearchParams({
        csrfToken,
        callbackUrl: "/signin",
        json: "true",
      });
      const blob = new Blob([body.toString()], {
        type: "application/x-www-form-urlencoded",
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/auth/signout", blob);
        return;
      }
      void fetch("/api/auth/signout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        keepalive: true,
      });
    };

    // pagehide covers tab close + refresh; beforeunload is intentionally omitted
    // (it races Google OAuth and double-fires with pagehide).
    window.addEventListener("pagehide", endSession);

    return () => {
      cancelled = true;
      window.clearInterval(refreshId);
      window.removeEventListener("pagehide", endSession);
    };
  }, [enabled]);

  return null;
};
