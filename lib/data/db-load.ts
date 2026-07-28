import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  personnel,
  processSteps,
  projectStepCompletions,
  projects,
} from "@/lib/db/schema";
import { projectToRow, toNum } from "@/lib/data/project-row";
import type { ProjectRow, SeedPersonnel, SeedProject } from "@/lib/data/types";
import { isDatabaseConfigured } from "@/lib/env";

export const dbReady = (): boolean =>
  Boolean(isDatabaseConfigured() && getDb());

export const loadPersonnelFromDb = async (): Promise<SeedPersonnel[] | null> => {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select().from(personnel).orderBy(asc(personnel.displayName));
  return rows.map((r) => ({
    id: r.id,
    displayName: r.displayName,
    notes: r.notes,
    isActive: r.isActive,
  }));
};

export const loadProjectsFromDb = async (): Promise<ProjectRow[] | null> => {
  const db = getDb();
  if (!db) return null;

  const [projectRows, people, steps, completions] = await Promise.all([
    db.select().from(projects),
    db.select().from(personnel),
    db.select().from(processSteps),
    db.select().from(projectStepCompletions),
  ]);

  if (projectRows.length === 0) return null;

  const peopleById = new Map(people.map((p) => [p.id, p]));
  const stepById = new Map(steps.map((s) => [s.id, s]));
  const completionsByProject = new Map<
    string,
    Array<{ stepCode: string; completedAt: string }>
  >();

  for (const c of completions) {
    const step = stepById.get(c.stepId);
    if (!step) continue;
    const list = completionsByProject.get(c.projectId) ?? [];
    list.push({
      stepCode: step.code,
      completedAt: c.completedAt.toISOString(),
    });
    completionsByProject.set(c.projectId, list);
  }

  const seedProjects: SeedProject[] = projectRows.map((p) => {
    const powe = p.powePreparerId ? peopleById.get(p.powePreparerId) : null;
    const plans = p.plansPreparerId ? peopleById.get(p.plansPreparerId) : null;
    return {
      id: p.id,
      publicId: p.publicId,
      itemNo: toNum(p.itemNo),
      ldfYear: p.ldfYear,
      section: p.section,
      name: p.name,
      location: p.location,
      approvedBudget: toNum(p.approvedBudget),
      poweAmount: toNum(p.poweAmount),
      accountCode: p.accountCode,
      legacyProjectCode: p.legacyProjectCode,
      powePreparerId: p.powePreparerId,
      plansPreparerId: p.plansPreparerId,
      powePreparerName: powe?.displayName ?? null,
      plansPreparerName: plans?.displayName ?? null,
      holdReason: p.holdReason,
      remarks: p.remarks,
      excelStatus: null,
      createdAt: p.createdAt.toISOString(),
      completions: completionsByProject.get(p.id) ?? [],
    };
  });

  return seedProjects.map(projectToRow);
};

export const countProjectsInDb = async (): Promise<number> => {
  const db = getDb();
  if (!db) return 0;
  const rows = await db.select({ id: projects.id }).from(projects);
  return rows.length;
};
