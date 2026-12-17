"use client";

import { useMemo, useState } from "react";
import type { ProcurementInput } from "@/app/actions/procurement";
import { ProcurementClock } from "@/components/procurement-clock";
import type { ProjectRow } from "@/lib/data/types";
import { fromDateInput, money, shortDate, toDateInput } from "@/lib/format";
import { HOLD_LABELS, type HoldReason } from "@/lib/process/holds";
import {
  buildProcurementTimeline,
  canSkipPreProcurement,
  getApplicableSteps,
  isHighAbc,
  isStepApplicable,
  PROCUREMENT_STEPS,
  validateProcurementSequence,
  type ProcurementFlags,
} from "@/lib/process/procurement";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full rounded-md border border-[var(--portal-line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--portal-accent)] disabled:bg-[var(--portal-soft)] disabled:text-[var(--portal-muted)]";

type ProcurementDrawerProps = {
  project: ProjectRow;
  canEdit: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: ProcurementInput) => void;
};

const flagsOf = (p: ProjectRow): ProcurementFlags => ({
  preProcurementSkipped: p.preProcurementSkipped,
  preBidExceptional: p.preBidExceptional,
  postQualExceptional: p.postQualExceptional,
  requiresHigherApproval: p.requiresHigherApproval,
});

export const ProcurementDrawer = ({
  project,
  canEdit,
  saving,
  error,
  onClose,
  onSave,
}: ProcurementDrawerProps) => {
  const [flags, setFlags] = useState<ProcurementFlags>(flagsOf(project));
  const [hold, setHold] = useState<HoldReason | null>(project.holdReason);
  const [byCode, setByCode] = useState(project.procurementByCode);
  const [nextDate, setNextDate] = useState(toDateInput(new Date().toISOString()));

  const abc = project.approvedBudget;
  const timeline = useMemo(
    () =>
      buildProcurementTimeline({
        ...flags,
        endorsedToBacAt: project.endorsedToBacAt,
        approvedBudget: abc,
        holdReason: hold,
        procurementByCode: byCode,
      }),
    [flags, project.endorsedToBacAt, abc, hold, byCode],
  );

  const doneCodes = PROCUREMENT_STEPS.filter(
    (s) => byCode[s.code] && isStepApplicable(s.code, flags),
  ).map((s) => s.code);
  const sequenceError = validateProcurementSequence(doneCodes, flags);
  const applicable = getApplicableSteps(flags);
  const lastDone = [...applicable].reverse().find((s) => byCode[s.code]);
  const current = timeline.find((c) => c.state === "current");

  const setFlag = (key: keyof ProcurementFlags, value: boolean) => {
    const next = { ...flags, [key]: value };
    setFlags(next);
    // Steps that stop applying lose their completion.
    setByCode((prev) => {
      const out = { ...prev };
      for (const s of PROCUREMENT_STEPS) {
        if (!isStepApplicable(s.code, next)) out[s.code] = null;
      }
      return out;
    });
  };

  const complete = (code: string) => {
    const iso = fromDateInput(nextDate);
    if (!iso) return;
    setByCode((prev) => ({ ...prev, [code]: iso }));
  };

  const revert = (code: string) => {
    setByCode((prev) => ({ ...prev, [code]: null }));
  };

  const save = () => {
    onSave({
      projectId: project.id,
      flags,
      holdReason: hold,
      completions: doneCodes.map((code) => ({
        stepCode: code,
        completedAt: byCode[code] as string,
      })),
    });
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/25"
        aria-label="Close panel"
        onClick={onClose}
      />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-[var(--portal-surface)] shadow-2xl sm:max-w-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--portal-line)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs tracking-wide text-[var(--portal-muted)] uppercase">
              {canEdit ? "Update procurement" : "View procurement"}
            </p>
            <h3 className="truncate text-lg font-semibold">{project.publicId}</h3>
            <p className="line-clamp-2 text-sm text-[var(--portal-muted)]">{project.name}</p>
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
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-[var(--portal-muted)]">ABC (approved budget)</p>
              <p className="font-medium">₱{money(abc)}</p>
              <p className="text-[11px] text-[var(--portal-muted)]">
                {abc == null
                  ? "Set the budget on Planning to apply the ₱50M limits."
                  : isHighAbc(abc)
                    ? "Above ₱50M limits apply"
                    : "₱50M and below limits apply"}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--portal-muted)]">Endorsed to BAC</p>
              <p className="font-medium">{shortDate(project.endorsedToBacAt) ?? "—"}</p>
            </div>
          </div>

          <fieldset className="space-y-2 rounded-lg border border-[var(--portal-line)] p-3 text-sm">
            <legend className="px-1 text-xs font-semibold">Applicability</legend>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!canEdit || (!flags.preProcurementSkipped && !canSkipPreProcurement(abc))}
                checked={flags.preProcurementSkipped}
                onChange={(e) => setFlag("preProcurementSkipped", e.target.checked)}
              />
              <span>
                Skip pre-procurement conference
                <span className="block text-[11px] text-[var(--portal-muted)]">
                  Allowed only when ABC is ₱5M and below.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!canEdit}
                checked={flags.preBidExceptional}
                onChange={(e) => setFlag("preBidExceptional", e.target.checked)}
              />
              <span>
                Exceptional case: pre-bid at least 30 days before bids
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!canEdit}
                checked={flags.postQualExceptional}
                onChange={(e) => setFlag("postQualExceptional", e.target.checked)}
              />
              <span>Exceptional case: post-qualification up to 45 days</span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!canEdit}
                checked={flags.requiresHigherApproval}
                onChange={(e) => setFlag("requiresHigherApproval", e.target.checked)}
              />
              <span>Contract requires higher-authority approval</span>
            </label>
          </fieldset>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--portal-muted)]">Hold</span>
            <select
              className={inputClass}
              disabled={!canEdit}
              value={hold ?? ""}
              onChange={(e) => setHold((e.target.value || null) as HoldReason | null)}
            >
              <option value="">No hold</option>
              {(Object.entries(HOLD_LABELS) as Array<[HoldReason, string]>).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
            {hold ? (
              <p className="text-[11px] text-amber-700">
                While on hold, the next step cannot be completed.
              </p>
            ) : null}
          </label>

          <ol className="space-y-2">
            {PROCUREMENT_STEPS.map((step, i) => {
              const cell = timeline[i];
              if (!cell) return null;
              const isLast = lastDone?.code === step.code;
              return (
                <li
                  key={step.code}
                  className={cn(
                    "rounded-lg border px-3 py-2.5",
                    cell.state === "current"
                      ? "border-[var(--portal-accent)] bg-[var(--portal-accent-soft)]/40"
                      : "border-[var(--portal-line)]",
                    cell.state === "na" && "opacity-60",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {i + 1}. {step.label}
                      </p>
                      <p className="text-[11px] text-[var(--portal-muted)]">{step.rule}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <ProcurementClock cell={cell} />
                    </div>
                  </div>

                  {canEdit && cell.state === "done" ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="date"
                        className={cn(inputClass, "w-auto py-1")}
                        value={toDateInput(byCode[step.code])}
                        onChange={(e) => {
                          const iso = fromDateInput(e.target.value);
                          if (iso) setByCode((prev) => ({ ...prev, [step.code]: iso }));
                        }}
                        aria-label={`${step.label} date`}
                      />
                      {isLast ? (
                        <button
                          type="button"
                          onClick={() => revert(step.code)}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          Revert
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {canEdit && cell.state === "current" ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="date"
                        className={cn(inputClass, "w-auto py-1")}
                        value={nextDate}
                        onChange={(e) => setNextDate(e.target.value)}
                        aria-label={`${step.label} completion date`}
                      />
                      <button
                        type="button"
                        onClick={() => complete(step.code)}
                        className="rounded-md bg-[var(--portal-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--portal-accent-hover)]"
                      >
                        Mark done
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>

          {!current && !hold && lastDone ? (
            <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Notice to Proceed issued. Procurement is complete.
            </p>
          ) : null}

          {sequenceError || error ? (
            <p className="text-sm text-red-600" role="alert">
              {sequenceError ?? error}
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
              disabled={saving || Boolean(sequenceError)}
              onClick={save}
              className="flex-1 rounded-md bg-[var(--portal-accent)] px-3 py-2.5 text-sm font-medium text-white hover:bg-[var(--portal-accent-hover)] disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
};
