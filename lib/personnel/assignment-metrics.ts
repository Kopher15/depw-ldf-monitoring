import type { ProjectRow } from "@/lib/data/types";
import { DRAFTING_DONE_CODE, PLANS_POWE_DONE_CODE } from "@/lib/process/steps";
import { getProjectStatusLabel } from "@/lib/process/status";

export type PersonnelProjectSummary = {
  id: string;
  publicId: string;
  name: string;
  location: string | null;
  approvedBudget: number | null;
  statusLabel: string;
  isDone: boolean;
  isCancelled: boolean;
};

export type PersonnelAssignmentMetrics = {
  assigned: number;
  /** Unfinished, still-active work (backlog). */
  pending: number;
  /** Own task finished (drafting or POWE), even if the project was later cancelled. */
  done: number;
  /** Cancelled before the person's task was finished — neither backlog nor accomplished. */
  cancelledUnfinished: number;
  projects: PersonnelProjectSummary[];
};

const isAssignedTo = (p: ProjectRow, personId: string) =>
  p.powePreparerId === personId || p.plansPreparerId === personId;

/**
 * Estimators (including one who drafts their own plans) finish at Plans & POWE
 * Done; a draftsman-only assignment finishes at Drafting Done.
 */
export const isTaskDone = (p: ProjectRow, personId: string) =>
  Boolean(
    p.completionByCode[
      p.powePreparerId === personId ? PLANS_POWE_DONE_CODE : DRAFTING_DONE_CODE
    ],
  );

export const isCancelled = (p: Pick<ProjectRow, "holdReason">) =>
  p.holdReason === "realigned_cancelled";

export const getAssignmentMetrics = (
  personId: string,
  projects: ProjectRow[],
): PersonnelAssignmentMetrics => {
  const assignedProjects = projects.filter((p) => isAssignedTo(p, personId));
  const summaries: PersonnelProjectSummary[] = assignedProjects.map((p) => {
    const done = isTaskDone(p, personId);
    const cancelled = isCancelled(p);
    const status = getProjectStatusLabel(p);
    return {
      id: p.id,
      publicId: p.publicId,
      name: p.name,
      location: p.location,
      approvedBudget: p.approvedBudget,
      statusLabel: cancelled && done ? `${status} · task done` : status,
      isDone: done,
      isCancelled: cancelled,
    };
  });

  const rank = (s: PersonnelProjectSummary) =>
    !s.isDone && !s.isCancelled ? 0 : s.isDone ? 1 : 2;
  summaries.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return a.publicId.localeCompare(b.publicId);
  });

  const done = summaries.filter((s) => s.isDone).length;
  const cancelledUnfinished = summaries.filter(
    (s) => !s.isDone && s.isCancelled,
  ).length;
  return {
    assigned: summaries.length,
    pending: summaries.length - done - cancelledUnfinished,
    done,
    cancelledUnfinished,
    projects: summaries,
  };
};
