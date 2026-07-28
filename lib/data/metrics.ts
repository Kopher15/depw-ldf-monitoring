import { countProjectsInDb } from "@/lib/data/db-load";
import { getPersonnel, getProjects, loadSeed } from "@/lib/data/projects";
import { PLANS_POWE_DONE_CODE } from "@/lib/process/steps";

export type PersonnelMetric = {
  id: string;
  displayName: string;
  assigned: number;
  completed: number;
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
      const assigned = projects.filter(
        (p) =>
          p.powePreparerId === person.id || p.plansPreparerId === person.id,
      );
      let completed = 0;
      for (const p of assigned) {
        if (p.completionByCode[PLANS_POWE_DONE_CODE]) completed += 1;
      }
      return {
        id: person.id,
        displayName: person.displayName,
        assigned: assigned.length,
        completed,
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
    yearAbc: [...byYear.values()].sort((a, b) => a.year - b.year),
    personnelMetrics,
  };
};
