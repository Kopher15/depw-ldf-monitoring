import type { ProjectRow } from "@/lib/data/types";
import { PLANS_POWE_DONE_CODE } from "@/lib/process/steps";
import { getProjectStatusLabel } from "@/lib/process/status";

export type PersonnelProjectSummary = {
  id: string;
  publicId: string;
  name: string;
  location: string | null;
  approvedBudget: number | null;
  statusLabel: string;
  isDone: boolean;
};

export type PersonnelAssignmentMetrics = {
  assigned: number;
  pending: number;
  done: number;
  projects: PersonnelProjectSummary[];
};

const isAssignedTo = (p: ProjectRow, personId: string) =>
  p.powePreparerId === personId || p.plansPreparerId === personId;

const isDone = (p: ProjectRow) =>
  Boolean(p.completionByCode[PLANS_POWE_DONE_CODE]);

export const getAssignmentMetrics = (
  personId: string,
  projects: ProjectRow[],
): PersonnelAssignmentMetrics => {
  const assignedProjects = projects.filter((p) => isAssignedTo(p, personId));
  const summaries: PersonnelProjectSummary[] = assignedProjects.map((p) => ({
    id: p.id,
    publicId: p.publicId,
    name: p.name,
    location: p.location,
    approvedBudget: p.approvedBudget,
    statusLabel: getProjectStatusLabel(p),
    isDone: isDone(p),
  }));

  summaries.sort((a, b) => {
    if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
    return a.publicId.localeCompare(b.publicId);
  });

  const done = summaries.filter((s) => s.isDone).length;
  return {
    assigned: summaries.length,
    pending: summaries.length - done,
    done,
    projects: summaries,
  };
};
