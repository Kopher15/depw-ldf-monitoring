"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  canFillDraftsmanSlot,
  canFillEstimatorSlot,
  PERSONNEL_CATEGORY_LABELS,
} from "@/lib/process/assignment";
import {
  applyProjectStatus,
  getProjectStatusValue,
  STATUS_OPTIONS,
} from "@/lib/process/status";
import { nextPublicId } from "@/lib/data/blank-project";
import type { ProjectRow, SeedPersonnel } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full rounded-md border border-[var(--portal-line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--portal-accent)] disabled:bg-[var(--portal-soft)] disabled:text-[var(--portal-muted)]";

type ProjectDrawerProps = {
  project: ProjectRow;
  personnel: SeedPersonnel[];
  /** Other projects used to allocate public IDs when year/section change. */
  siblingProjects: ProjectRow[];
  isNew?: boolean;
  canEdit: boolean;
  /** Supervisor-only: may change the Estimator / Draftsman slots. */
  canAssign: boolean;
  focusAssignment?: boolean;
  onClose: () => void;
  onSave: (project: ProjectRow) => void;
};

type PersonOption = SeedPersonnel & { current?: boolean };

const withCurrent = (
  list: SeedPersonnel[],
  id: string | null,
  name: string | null,
  all: SeedPersonnel[],
): PersonOption[] => {
  if (!id || list.some((p) => p.id === id)) return list;
  const known = all.find((p) => p.id === id);
  return [
    ...list,
    {
      id,
      displayName: known?.displayName ?? name ?? "Unknown",
      category: known?.category ?? null,
      notes: null,
      isActive: known?.isActive ?? false,
      current: true,
    },
  ];
};

export const ProjectDrawer = ({
  project,
  personnel,
  siblingProjects,
  isNew = false,
  canEdit,
  canAssign,
  focusAssignment = false,
  onClose,
  onSave,
}: ProjectDrawerProps) => {
  const [draft, setDraft] = useState(project);
  const [error, setError] = useState<string | null>(null);
  const assignRef = useRef<HTMLFieldSetElement>(null);
  const canSave = canEdit || canAssign;

  useEffect(() => {
    setDraft(project);
    setError(null);
  }, [project]);

  useEffect(() => {
    if (focusAssignment) {
      assignRef.current?.scrollIntoView({ block: "center" });
      assignRef.current?.querySelector("select")?.focus();
    }
  }, [focusAssignment]);

  const estimatorOptions = useMemo(() => {
    const list = personnel.filter(
      (p) => p.isActive && canFillEstimatorSlot(p.category),
    );
    return withCurrent(list, draft.powePreparerId, draft.powePreparerName, personnel)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [personnel, draft.powePreparerId, draft.powePreparerName]);

  const draftsmanOptions = useMemo(() => {
    const list = personnel.filter(
      (p) => p.isActive && canFillDraftsmanSlot(p.category),
    );
    return withCurrent(list, draft.plansPreparerId, draft.plansPreparerName, personnel)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [personnel, draft.plansPreparerId, draft.plansPreparerName]);

  const estimatorDraftsItself =
    Boolean(draft.powePreparerId) && draft.powePreparerId === draft.plansPreparerId;
  const unclassifiedCount = personnel.filter(
    (p) => p.isActive && !p.category,
  ).length;

  const patch = (partial: Partial<ProjectRow>) => {
    setDraft((prev) => {
      const next = { ...prev, ...partial };
      const sectionOrYearChanged =
        (partial.section !== undefined && partial.section !== prev.section) ||
        (partial.ldfYear !== undefined && partial.ldfYear !== prev.ldfYear);
      if (sectionOrYearChanged) {
        // Always auto-allocate HOR/VER/OTH-yy-nn from siblings (exclude self).
        next.publicId = nextPublicId(
          siblingProjects.filter((p) => p.id !== prev.id),
          next.section,
          next.ldfYear,
        );
      }
      return next;
    });
  };

  const setEstimator = (personnelId: string) => {
    const person = personnel.find((p) => p.id === personnelId);
    const name = person?.displayName ?? null;
    patch({
      powePreparerId: personnelId || null,
      powePreparerName: name,
      ...(estimatorDraftsItself
        ? { plansPreparerId: personnelId || null, plansPreparerName: name }
        : {}),
    });
  };

  const setDraftsman = (personnelId: string) => {
    const person = personnel.find((p) => p.id === personnelId);
    patch({
      plansPreparerId: personnelId || null,
      plansPreparerName: person?.displayName ?? null,
    });
  };

  const toggleEstimatorDrafts = (checked: boolean) => {
    patch(
      checked
        ? {
            plansPreparerId: draft.powePreparerId,
            plansPreparerName: draft.powePreparerName,
          }
        : { plansPreparerId: null, plansPreparerName: null },
    );
  };

  const save = () => {
    if (!draft.name.trim()) {
      setError("Program / Project name is required.");
      return;
    }
    if (!draft.publicId.trim()) {
      setError("Project ID is required.");
      return;
    }
    onSave({ ...draft, name: draft.name.trim() });
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/25"
        aria-label="Close panel"
        onClick={onClose}
      />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-[var(--portal-surface)] shadow-2xl sm:max-w-lg">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--portal-line)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs tracking-wide text-[var(--portal-muted)] uppercase">
              {isNew
                ? "Add project"
                : canEdit
                  ? "Edit project"
                  : canAssign
                    ? "Assign personnel"
                    : "View project"}
            </p>
            <h3 className="truncate text-lg font-semibold">{draft.publicId}</h3>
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
          {draft.isEndorsed ? (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              Endorsed to BAC on{" "}
              {new Date(draft.endorsedToBacAt ?? "").toLocaleDateString("en-PH", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
              . The planning checklist is frozen; status and holds now live on
              the Procurement sheet.
            </p>
          ) : null}
          <Field label="Planning status">
            <select
              className={inputClass}
              disabled={!canEdit || draft.isEndorsed}
              value={getProjectStatusValue(draft)}
              onChange={(e) =>
                setDraft(applyProjectStatus(draft, e.target.value))
              }
            >
              <optgroup label="Progress">
                {STATUS_OPTIONS.filter((o) => o.kind !== "hold").map((o) => (
                  <option
                    key={o.value}
                    value={
                      o.kind === "step" ? `step:${o.value}` : o.value
                    }
                  >
                    {o.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="On hold / exception">
                {STATUS_OPTIONS.filter((o) => o.kind === "hold").map((o) => (
                  <option key={o.value} value={`hold:${o.value}`}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <p className="mt-1 text-[11px] text-[var(--portal-muted)]">
              Progress {draft.percentComplete}% · choosing a status updates the
              checklist through that step.
            </p>
          </Field>

          <Field label="Project ID">
            <input
              className={inputClass}
              disabled
              readOnly
              value={draft.publicId}
              aria-readonly="true"
            />
            <p className="mt-1 text-[11px] text-[var(--portal-muted)]">
              Auto-generated from LDF year and section (HOR / VER / OTH). Not
              editable — changes when you switch classification or year.
            </p>
          </Field>
          <Field label="Program / Project">
            <textarea
              className={cn(inputClass, "min-h-[4.5rem]")}
              disabled={!canEdit}
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="LDF Year">
              <input
                type="number"
                className={inputClass}
                disabled={!canEdit}
                value={draft.ldfYear}
                onChange={(e) =>
                  patch({ ldfYear: Number(e.target.value) || draft.ldfYear })
                }
              />
            </Field>
            <Field label="Section">
              <select
                className={inputClass}
                disabled={!canEdit}
                value={draft.section}
                onChange={(e) =>
                  patch({
                    section: e.target.value as ProjectRow["section"],
                  })
                }
              >
                <option value="horizontal">Horizontal</option>
                <option value="vertical">Vertical</option>
                <option value="other">Other structures</option>
              </select>
            </Field>
          </div>
          <Field label="Location">
            <input
              className={inputClass}
              disabled={!canEdit}
              value={draft.location ?? ""}
              onChange={(e) => patch({ location: e.target.value || null })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Approved Budget">
              <input
                type="number"
                step="0.01"
                className={inputClass}
                disabled={!canEdit}
                value={draft.approvedBudget ?? ""}
                onChange={(e) =>
                  patch({
                    approvedBudget:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </Field>
            <Field label="POWE Amount">
              <input
                type="number"
                step="0.01"
                className={inputClass}
                disabled={!canEdit}
                value={draft.poweAmount ?? ""}
                onChange={(e) =>
                  patch({
                    poweAmount:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </Field>
          </div>
          <fieldset
            ref={assignRef}
            className={cn(
              "space-y-3 rounded-lg border p-3",
              focusAssignment
                ? "border-amber-300 bg-amber-50/60"
                : "border-[var(--portal-line)]",
            )}
          >
            <legend className="px-1 text-xs font-semibold text-[var(--portal-ink)]">
              Assignment
            </legend>
            {!canAssign ? (
              <p className="text-[11px] text-[var(--portal-muted)]">
                Only a supervisor assigns the estimator and draftsman.
              </p>
            ) : unclassifiedCount > 0 ? (
              <p className="text-[11px] text-[var(--portal-muted)]">
                {unclassifiedCount} active personnel have no category yet and are
                not listed. Classify them in Personnel.
              </p>
            ) : null}
            <Field label="Estimator">
              <select
                className={inputClass}
                disabled={!canAssign}
                value={draft.powePreparerId ?? ""}
                onChange={(e) => setEstimator(e.target.value)}
              >
                <option value="">— Unassigned —</option>
                {estimatorOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName}
                    {p.current && !canFillEstimatorSlot(p.category)
                      ? " (not an estimator)"
                      : !p.isActive
                        ? " (inactive)"
                        : ""}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={!canAssign || !draft.powePreparerId}
                checked={estimatorDraftsItself}
                onChange={(e) => toggleEstimatorDrafts(e.target.checked)}
              />
              This estimator also prepares the plans
            </label>
            <Field label="Draftsman">
              <select
                className={inputClass}
                disabled={!canAssign || estimatorDraftsItself}
                value={draft.plansPreparerId ?? ""}
                onChange={(e) => setDraftsman(e.target.value)}
              >
                <option value="">—</option>
                {draftsmanOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName}
                    {p.category ? ` (${PERSONNEL_CATEGORY_LABELS[p.category]})` : " (unclassified)"}
                    {!p.isActive ? " (inactive)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          </fieldset>
          <Field label="Remarks">
            <textarea
              className={cn(inputClass, "min-h-[4rem]")}
              disabled={!canEdit}
              value={draft.remarks ?? ""}
              onChange={(e) => patch({ remarks: e.target.value || null })}
            />
          </Field>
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
            {canSave ? "Cancel" : "Close"}
          </button>
          {canSave ? (
            <button
              type="button"
              onClick={save}
              className="flex-1 rounded-md bg-[var(--portal-accent)] px-3 py-2.5 text-sm font-medium text-white hover:bg-[var(--portal-accent-hover)]"
            >
              {isNew ? "Add project" : "Save changes"}
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
};

const Field = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <label className="block space-y-1.5">
    <span className="text-xs font-medium text-[var(--portal-muted)]">
      {label}
    </span>
    {children}
  </label>
);
