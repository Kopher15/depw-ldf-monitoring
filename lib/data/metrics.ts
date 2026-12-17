import { countProjectsInDb } from "@/lib/data/db-load";
import { getPersonnel, getProjects, loadSeed } from "@/lib/data/projects";
import { isUnassigned } from "@/lib/process/assignment";
import { getAssignmentMetrics } from "@/lib/personnel/assignment-metrics";

export type PersonnelMetric = {
  id: string;
  displayName: string;
  assigned: number;
  /** Own task finished (drafting or POWE), including projects cancelled afterwards. */
  completed: number;
  /** Unfinished active work; cancelled projects are never backlog. */
  pending: number;
  /** Avg days to complete a POWE — blank until reliable timestamps exist. */
  avgDaysToPowe: number | null;
};

export type YearAbcMetric = {
  year: number;
  abcComplete: number;
  total: number;
};

export const getDashboardMetrics = async () => {
  const [projects, personnel, seed, dbCount] = await Promise.all([
    getProjects(),
    getPersonnel(),
    loadSeed(),
    countProjectsInDb(),
  ]);

  const byYear = new Map<number, YearAbcMetric>();
  for (const p of projects) {
    const cur = byYear.get(p.ldfYear) ?? {
      year: p.ldfYear,
      abcComplete: 0,
      total: 0,
    };
    cur.total += 1;
    if (p.isAbcComplete) cur.abcComplete += 1;
    byYear.set(p.ldfYear, cur);
  }

  const personnelMetrics: PersonnelMetric[] = personnel
    .map((person) => {
      const m = getAssignmentMetrics(person.id, projects);
      return {
        id: person.id,
        displayName: person.displayName,
        assigned: m.assigned,
        completed: m.done,
        pending: m.pending,
        // Keep blank for imported Excel rows — no trustworthy POWE duration yet.
        avgDaysToPowe: null as number | null,
      };
    })
    .filter((m) => m.assigned > 0)
    .sort((a, b) => b.assigned - a.assigned);

  return {
    generatedAt: seed.generatedAt,
    dataSource: dbCount > 0 ? ("neon" as const) : ("seed" as const),
    projectCount: projects.length,
    abcCompleteCount: projects.filter((p) => p.isAbcComplete).length,
    onHoldCount: projects.filter((p) => p.holdReason).length,
    unassignedCount: projects.filter(isUnassigned).length,
    inProcurementCount: projects.filter((p) => p.isEndorsed && !p.isNtpIssued)
      .length,
    ntpIssuedCount: projects.filter((p) => p.isNtpIssued).length,
    yearAbc: [...byYear.values()].sort((a, b) => a.year - b.year),
    personnelMetrics,
  };
};
