import { HOLD_LABELS, type HoldReason } from "@/lib/process/holds";
import { withProcurement } from "@/lib/process/procurement-row";
import { PROCESS_STEPS } from "@/lib/process/steps";
import type { ProjectRow } from "@/lib/data/types";

export const STATUS_NOT_STARTED = "not_started";

export type StatusOption =
  | { kind: "not_started"; value: typeof STATUS_NOT_STARTED; label: string }
  | { kind: "step"; value: string; label: string }
  | { kind: "hold"; value: HoldReason; label: string };

export const STATUS_OPTIONS: StatusOption[] = [
  { kind: "not_started", value: STATUS_NOT_STARTED, label: "Not started" },
  ...PROCESS_STEPS.map((s) => ({
    kind: "step" as const,
    value: s.code,
    label: s.label,
  })),
  ...(
    Object.entries(HOLD_LABELS) as Array<[HoldReason, string]>
  ).map(([value, label]) => ({
    kind: "hold" as const,
    value,
    label,
  })),
];

export const recomputeRow = (p: ProjectRow): ProjectRow => {
  const doneCount = PROCESS_STEPS.filter((s) =>
    Boolean(p.completionByCode[s.code]),
  ).length;
  const maxOrder = Math.max(
    0,
    ...PROCESS_STEPS.filter((s) => p.completionByCode[s.code]).map(
      (s) => s.sortOrder,
    ),
  );
  const next = PROCESS_STEPS.find((s) => s.sortOrder === maxOrder + 1);
  return withProcurement({
    ...p,
    percentComplete: Math.round((doneCount / PROCESS_STEPS.length) * 100),
    currentStepCode:
      p.holdReason || p.endorsedToBacAt ? null : (next?.code ?? null),
    isAbcComplete: Boolean(p.completionByCode.abc_done) && !p.holdReason,
  });
};

type StatusInput = Pick<ProjectRow, "completionByCode" | "holdReason">;

/** Current display status for filters / single dropdown. */
export const getProjectStatusValue = (p: StatusInput): string => {
  if (p.holdReason) return `hold:${p.holdReason}`;
  const maxOrder = getMaxCompletedOrder(p.completionByCode);
  if (maxOrder === 0) return STATUS_NOT_STARTED;
  const step = PROCESS_STEPS.find((s) => s.sortOrder === maxOrder);
  return step ? `step:${step.code}` : STATUS_NOT_STARTED;
};

export const getMaxCompletedOrder = (
  completionByCode: Record<string, string | null>,
): number =>
  Math.max(
    0,
    ...PROCESS_STEPS.filter((s) => completionByCode[s.code]).map(
      (s) => s.sortOrder,
    ),
  );

export const completionMapFrom = (
  completions: Array<{ stepCode: string; completedAt: string }>,
): Record<string, string | null> => {
  const map: Record<string, string | null> = {};
  for (const s of PROCESS_STEPS) map[s.code] = null;
  for (const c of completions) map[c.stepCode] = c.completedAt;
  return map;
};

export const getProjectStatusLabel = (p: StatusInput): string => {
  const value = getProjectStatusValue(p);
  if (value === STATUS_NOT_STARTED) return "Not started";
  if (value.startsWith("hold:")) {
    return HOLD_LABELS[value.slice(5) as HoldReason];
  }
  if (value.startsWith("step:")) {
    return (
      PROCESS_STEPS.find((s) => s.code === value.slice(5))?.label ?? value
    );
  }
  return value;
};

export const applyProjectStatus = (
  project: ProjectRow,
  statusValue: string,
): ProjectRow => {
  const now = new Date().toISOString();

  if (statusValue === STATUS_NOT_STARTED) {
    const completionByCode: Record<string, string | null> = {};
    for (const s of PROCESS_STEPS) completionByCode[s.code] = null;
    return recomputeRow({
      ...project,
      holdReason: null,
      completionByCode,
      completions: [],
    });
  }

  if (statusValue.startsWith("hold:")) {
    const hold = statusValue.slice(5) as HoldReason;
    return recomputeRow({ ...project, holdReason: hold });
  }

  if (statusValue.startsWith("step:")) {
    const code = statusValue.slice(5);
    const target = PROCESS_STEPS.find((s) => s.code === code);
    if (!target) return project;
    const completionByCode: Record<string, string | null> = {};
    const completions: ProjectRow["completions"] = [];
    for (const s of PROCESS_STEPS) {
      if (s.sortOrder <= target.sortOrder) {
        const existing = project.completionByCode[s.code];
        const at = existing ?? now;
        completionByCode[s.code] = at;
        completions.push({ stepCode: s.code, completedAt: at });
      } else {
        completionByCode[s.code] = null;
      }
    }
    return recomputeRow({
      ...project,
      holdReason: null,
      completionByCode,
      completions,
    });
  }

  return project;
};
