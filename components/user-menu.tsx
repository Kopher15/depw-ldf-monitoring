"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLE_LABELS } from "@/lib/auth/access";
import { getUserInitials } from "@/lib/user-initials";
import { useAppRole } from "@/components/role-context";
import { useShellUser } from "@/components/providers";
import { cn } from "@/lib/utils";

export const UserMenu = () => {
  const user = useShellUser();
  const { role, isPreview, setRole } = useAppRole();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const name = user?.name ?? null;
  const email = user?.email ?? null;
  const initials = getUserInitials(name, email);
  const roleLabel = ROLE_LABELS[role];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const onSignOut = () => {
    setOpen(false);
    if (isPreview) {
      window.localStorage.removeItem("depw-preview-role");
      setRole("secretary");
      router.push("/");
      return;
    }
    window.location.href = "/api/auth/signout?callbackUrl=/";
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex size-8 items-center justify-center rounded-full bg-[var(--portal-accent-soft)] text-xs font-semibold text-[var(--portal-accent)] hover:opacity-90"
        aria-label="Account menu"
        aria-expanded={open}
      >
        {initials}
      </button>
      {open ? (
        <div
          className={cn(
            "absolute right-0 z-50 mt-2 w-64 rounded-lg border border-[var(--portal-line)]",
            "bg-[var(--portal-surface)] p-3 shadow-lg",
          )}
          role="menu"
        >
          <p className="truncate text-sm font-semibold text-[var(--portal-ink)]">
            {name ?? "Signed in"}
          </p>
          <p className="truncate text-xs text-[var(--portal-muted)]">
            {email ?? "—"}
          </p>
          <p className="mt-1 text-xs text-[var(--portal-muted)]">{roleLabel}</p>
          <button
            type="button"
            role="menuitem"
            onClick={onSignOut}
            className="mt-3 w-full rounded-md border border-[var(--portal-line)] px-3 py-2 text-sm font-medium text-[var(--portal-ink)] hover:bg-[var(--portal-soft)]"
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
};
