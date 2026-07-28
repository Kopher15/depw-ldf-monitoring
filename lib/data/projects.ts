import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  ABC_DONE_CODE,
  PROCESS_STEPS,
} from "@/lib/process/steps";
import type {
  ProjectRow,
  SeedAllowlist,
  SeedPayload,
  SeedPersonnel,
  SeedProject,
} from "@/lib/data/types";

let cached: SeedPayload | null = null;

export const loadSeed = async (): Promise<SeedPayload> => {
  if (cached) return cached;
  const file = path.join(process.cwd(), "data", "seed.json");
  const raw = await readFile(file, "utf8");
  cached = JSON.parse(raw) as SeedPayload;
  return cached;
};

const toRow = (project: SeedProject): ProjectRow => {
  const completionByCode: Record<string, string | null> = {};
  for (const step of PROCESS_STEPS) {
    completionByCode[step.code] = null;
  }
  for (const c of project.completions) {
    completionByCode[c.stepCode] = c.completedAt;
  }
  const doneCount = project.completions.length;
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

  return {
    ...project,
    percentComplete: Math.round((doneCount / total) * 100),
    completionByCode,
    currentStepCode: project.holdReason ? null : (next?.code ?? null),
    isAbcComplete,
  };
};

export type ProjectFilters = {
  year?: number;
  section?: "horizontal" | "vertical" | "other" | "all";
  q?: string;
  preparerId?: string;
};

export const getProjects = async (
  filters: ProjectFilters = {},
): Promise<ProjectRow[]> => {
  const seed = await loadSeed();
  let rows = seed.projects.map(toRow);

  if (filters.year) {
    rows = rows.filter((p) => p.ldfYear === filters.year);
  }
  if (filters.section && filters.section !== "all") {
    rows = rows.filter((p) => p.section === filters.section);
  }
  if (filters.preparerId) {
    rows = rows.filter(
      (p) =>
        p.powePreparerId === filters.preparerId ||
        p.plansPreparerId === filters.preparerId,
    );
  }
  if (filters.q?.trim()) {
    const q = filters.q.trim().toLowerCase();
    rows = rows.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.publicId.toLowerCase().includes(q) ||
        (p.location?.toLowerCase().includes(q) ?? false) ||
        (p.accountCode?.toLowerCase().includes(q) ?? false),
    );
  }

  return rows.sort((a, b) => {
    if (a.ldfYear !== b.ldfYear) return b.ldfYear - a.ldfYear;
    if (a.section !== b.section) return a.section.localeCompare(b.section);
    return a.publicId.localeCompare(b.publicId);
  });
};

export const getPersonnel = async (): Promise<SeedPersonnel[]> => {
  const seed = await loadSeed();
  return seed.personnel.filter((p) => p.isActive);
};

export const getAllPersonnel = async (): Promise<SeedPersonnel[]> => {
  const seed = await loadSeed();
  return [...seed.personnel].sort((a, b) =>
    a.displayName.localeCompare(b.displayName),
  );
};

export const getAllowlist = async (): Promise<SeedAllowlist[]> => {
  const seed = await loadSeed();
  const rows = seed.allowlist ?? [];
  return [...rows].sort((a, b) => a.email.localeCompare(b.email));
};

export const getAvailableYears = async (): Promise<number[]> => {
  const seed = await loadSeed();
  return [...new Set(seed.projects.map((p) => p.ldfYear))].sort(
    (a, b) => a - b,
  );
};
