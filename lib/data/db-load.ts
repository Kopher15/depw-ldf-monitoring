import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  personnel,
  processSteps,
  procurementCompletions,
  projectStepCompletions,
  projects,
} from "@/lib/db/schema";
import { projectToRow, toNum } from "@/lib/data/project-row";
import type {
  ProjectRow,
  SeedCompletion,
  SeedPersonnel,
  SeedProject,
} from "@/lib/data/types";
import { isDatabaseConfigured } from "@/lib/env";

export const dbReady = (): boolean =>
  Boolean(isDatabaseConfigured() && getDb());

export const toSeedPersonnel = (
  r: typeof personnel.$inferSelect,
): SeedPersonnel => ({
  id: r.id,
  displayName: r.displayName,
  category: r.category,
  notes: r.notes,
  isActive: r.isActive,
});

export const loadPersonnelFromDb = async (): Promise<SeedPersonnel[] | null> => {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select().from(personnel).orderBy(asc(personnel.displayName));
  return rows.map(toSeedPersonnel);
};

const groupByProject = (
  rows: Array<{ projectId: string; stepCode: string | undefined; completedAt: Date }>,
): Map<string, SeedCompletion[]> => {
  const out = new Map<string, SeedCompletion[]>();
  for (const r of rows) {
    if (!r.stepCode) continue;
    const list = out.get(r.projectId) ?? [];
    list.push({ stepCode: r.stepCode, completedAt: r.completedAt.toISOString() });
    out.set(r.projectId, list);
  }
  return out;
};

export const loadProjectsFromDb = async (): Promise<ProjectRow[] | null> => {
  const db = getDb();
  if (!db) return null;

  const [projectRows, people, steps, completions, procurement] =
    await Promise.all([
      db.select().from(projects),
      db.select().from(personnel),
      db.select().from(processSteps),
      db.select().from(projectStepCompletions),
      db.select().from(procurementCompletions),
    ]);

  if (projectRows.length === 0) return null;

  const peopleById = new Map(people.map((p) => [p.id, p]));
  const stepCodeById = new Map(steps.map((s) => [s.id, s.code]));
  const completionsByProject = groupByProject(
    completions.map((c) => ({
      projectId: c.projectId,
      stepCode: stepCodeById.get(c.stepId),
      completedAt: c.completedAt,
    })),
  );
  const procurementByProject = groupByProject(procurement);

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
      endorsedToBacAt: p.endorsedToBacAt?.toISOString() ?? null,
      procurementCompletions: procurementByProject.get(p.id) ?? [],
      preProcurementSkipped: p.preProcurementSkipped,
      preBidExceptional: p.preBidExceptional,
      postQualExceptional: p.postQualExceptional,
      requiresHigherApproval: p.requiresHigherApproval,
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
