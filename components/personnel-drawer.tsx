"use client";

import { useEffect, useState } from "react";
import type { SeedPersonnel } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full rounded-md border border-[var(--portal-line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--portal-accent)] disabled:bg-[var(--portal-soft)] disabled:text-[var(--portal-muted)]";

type PersonnelDrawerProps = {
  person: SeedPersonnel;
  isNew: boolean;
  canEdit: boolean;
  /** Supervisor-only: may set Estimator / Draftsman. */
  canClassify: boolean;
  onClose: () => void;
  onSave: (person: SeedPersonnel) => void;
};

export const PersonnelDrawer = ({
  person,
  isNew,
  canEdit,
  canClassify,
  onClose,
  onSave,
}: PersonnelDrawerProps) => {
  const [draft, setDraft] = useState(person);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(person);
    setError(null);
  }, [person]);

  const save = () => {
    const name = draft.displayName.trim();
    if (!name) {
      setError("Name is required.");
      return;
    }
    onSave({ ...draft, displayName: name, notes: draft.notes?.trim() || null });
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
              {isNew ? "Add personnel" : canEdit ? "Edit personnel" : "View personnel"}
            </p>
            <h3 className="text-lg font-semibold">
              {draft.displayName.trim() || "New person"}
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
              Name
            </span>
            <input
              className={inputClass}
              disabled={!canEdit}
              value={draft.displayName}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, displayName: e.target.value }))
              }
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--portal-muted)]">
              Category
            </span>
            <select
              className={inputClass}
              disabled={!canClassify}
              value={draft.category ?? ""}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  category: (e.target.value || null) as SeedPersonnel["category"],
                }))
              }
            >
              <option value="">Unclassified (not assignable)</option>
              <option value="estimator">Estimator</option>
              <option value="draftsman">Draftsman</option>
            </select>
            <p className="text-[11px] text-[var(--portal-muted)]">
              Estimators are engineers; some also prepare their own plans and
              drawings. Draftsmen draft plans before turnover to the estimator
              and can never be the estimator.
              {!canClassify ? " Only a supervisor can change this." : ""}
            </p>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--portal-muted)]">
              Notes
            </span>
            <textarea
              className={cn(inputClass, "min-h-[4.5rem]")}
              disabled={!canEdit}
              value={draft.notes ?? ""}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  notes: e.target.value || null,
                }))
              }
            />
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
              Active (shown in assignment lists)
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
            {canEdit || canClassify ? "Cancel" : "Close"}
          </button>
          {canEdit || canClassify ? (
            <button
              type="button"
              onClick={save}
              className="flex-1 rounded-md bg-[var(--portal-accent)] px-3 py-2.5 text-sm font-medium text-white hover:bg-[var(--portal-accent-hover)]"
            >
              {isNew ? "Add person" : "Save changes"}
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
};
