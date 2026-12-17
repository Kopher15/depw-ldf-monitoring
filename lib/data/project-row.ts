import {
  ABC_DONE_CODE,
  PROCESS_STEPS,
  withImpliedDrafting,
} from "@/lib/process/steps";
import type { SeedProject, ProjectRow } from "@/lib/data/types";
import { withProcurement } from "@/lib/process/procurement-row";
import { getProjectStatusLabel } from "@/lib/process/status";

export const projectToRow = (input: SeedProject): ProjectRow => {
  const project = { ...input, completions: withImpliedDrafting(input.completions) };
  const completionByCode: Record<string, string | null> = {};
  for (const step of PROCESS_STEPS) {
    completionByCode[step.code] = null;
  }
  for (const c of project.completions) {
    completionByCode[c.stepCode] = c.completedAt;
  }
  const doneCount = PROCESS_STEPS.filter((s) => completionByCode[s.code]).length;
  const total = PROCESS_STEPS.length;
  const maxOrder = Math.max(
    0,
    ...project.completions.map((c) => {
      const step = PROCESS_STEPS.find((s) => s.code === c.stepCode);
      return step?.sortOrder ?? 0;
    }),
  );
  const next = PROCESS_STEPS.find((s) => s.sortOrder === maxOrder + 1);
  const isAbcComplete =
    Boolean(completionByCode[ABC_DONE_CODE]) && !project.holdReason;

  const row: ProjectRow = withProcurement({
    ...project,
    endorsedToBacAt: project.endorsedToBacAt ?? null,
    procurementCompletions: project.procurementCompletions ?? [],
    preProcurementSkipped: project.preProcurementSkipped ?? false,
    preBidExceptional: project.preBidExceptional ?? false,
    postQualExceptional: project.postQualExceptional ?? false,
    requiresHigherApproval: project.requiresHigherApproval ?? false,
    percentComplete: Math.round((doneCount / total) * 100),
    completionByCode,
    currentStepCode:
      project.holdReason || project.endorsedToBacAt ? null : (next?.code ?? null),
    isAbcComplete,
  });

  // Keep excelStatus aligned with live checklist when missing/stale.
  if (!row.excelStatus) {
    row.excelStatus = getProjectStatusLabel(row);
  }
  return row;
};

export const toNum = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
