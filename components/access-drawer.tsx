"use client";

import { useEffect, useState } from "react";
import type { SeedAllowlist } from "@/lib/data/types";

const inputClass =
  "w-full rounded-md border border-[var(--portal-line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--portal-accent)] disabled:bg-[var(--portal-soft)] disabled:text-[var(--portal-muted)]";

type AccessDrawerProps = {
  entry: SeedAllowlist;
  isNew: boolean;
  canEdit: boolean;
  canManageSupervisors: boolean;
  existingEmails: string[];
  onClose: () => void;
  onSave: (entry: SeedAllowlist) => void;
};

export const AccessDrawer = ({
  entry,
  isNew,
  canEdit,
  canManageSupervisors,
  existingEmails,
  onClose,
  onSave,
}: AccessDrawerProps) => {
  const [draft, setDraft] = useState(entry);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(entry);
    setError(null);
  }, [entry]);

  const save = () => {
    const email = draft.email.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid email address.");
      return;
    }
    const duplicate = existingEmails.some(
      (e) => e === email && e !== entry.email.trim().toLowerCase(),
    );
    if (duplicate) {
      setError("That email is already on the allowlist.");
      return;
    }
    onSave({ ...draft, email });
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/25"
        aria-label="Close panel"
        onClick={onClose}
      />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-[var(--portal-surface)] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--portal-line)] px-5 py-4">
          <div>
            <p className="text-xs tracking-wide text-[var(--portal-muted)] uppercase">
              {isNew ? "Add user" : canEdit ? "Edit user" : "View user"}
            </p>
            <h3 className="truncate text-lg font-semibold">
              {draft.displayName?.trim() || draft.email || "New access"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--portal-muted)] hover:bg-[var(--portal-soft)]"
          >
            Close
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--portal-muted)]">
              Username
            </span>
            <input
              className={inputClass}
              disabled
              value={draft.displayName?.trim() || "—"}
              readOnly
            />
            <p className="text-[11px] text-[var(--portal-muted)]">
              Always matches the Google display name after sign-in.
            </p>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--portal-muted)]">
              Gmail
            </span>
            <input
              type="email"
              className={inputClass}
              disabled={!canEdit}
              value={draft.email}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, email: e.target.value }))
              }
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--portal-muted)]">
              Role
            </span>
            <select
              className={inputClass}
              disabled={!canEdit}
              value={draft.role}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  role: e.target.value as SeedAllowlist["role"],
                }))
              }
            >
              {canManageSupervisors || draft.role === "supervisor" ? (
                <option value="supervisor">Supervisor</option>
              ) : null}
              <option value="secretary">Editor (secretary)</option>
              <option value="division_head">Viewer (division head)</option>
            </select>
            <p className="text-[11px] text-[var(--portal-muted)]">
              Supervisors assign personnel, receive project alerts, and can use
              every feature. Only a supervisor can grant this role.
            </p>
          </label>
          {!isNew ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.isActive}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, isActive: e.target.checked }))
                }
              />
              Active (can sign in)
            </label>
          ) : null}
          {error ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex gap-2 border-t border-[var(--portal-line)] px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-md border border-[var(--portal-line)] px-3 py-2.5 text-sm font-medium hover:bg-[var(--portal-soft)]"
          >
            {canEdit ? "Cancel" : "Close"}
          </button>
          {canEdit ? (
            <button
              type="button"
              onClick={save}
              className="flex-1 rounded-md bg-[var(--portal-accent)] px-3 py-2.5 text-sm font-medium text-white hover:bg-[var(--portal-accent-hover)]"
            >
              {isNew ? "Add user" : "Save changes"}
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
};
