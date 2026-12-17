import { readFile } from "node:fs/promises";
import path from "node:path";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { allowlist as allowlistTable } from "@/lib/db/schema";
import {
  loadPersonnelFromDb,
  loadProjectsFromDb,
} from "@/lib/data/db-load";
import { projectToRow } from "@/lib/data/project-row";
import type {
  ProjectRow,
  SeedAllowlist,
  SeedPayload,
  SeedPersonnel,
} from "@/lib/data/types";

let cached: SeedPayload | null = null;

export const loadSeed = async (): Promise<SeedPayload> => {
  if (cached) return cached;
  const file = path.join(process.cwd(), "data", "seed.json");
  const raw = await readFile(file, "utf8");
  cached = JSON.parse(raw) as SeedPayload;
  return cached;
};

export type ProjectFilters = {
  year?: number;
  section?: "horizontal" | "vertical" | "other" | "all";
  q?: string;
  preparerId?: string;
};

const applyFilters = (
  rows: ProjectRow[],
  filters: ProjectFilters,
): ProjectRow[] => {
  let out = rows;
  if (filters.year) {
    out = out.filter((p) => p.ldfYear === filters.year);
  }
  if (filters.section && filters.section !== "all") {
    out = out.filter((p) => p.section === filters.section);
  }
  if (filters.preparerId) {
    out = out.filter(
      (p) =>
        p.powePreparerId === filters.preparerId ||
        p.plansPreparerId === filters.preparerId,
    );
  }
  if (filters.q?.trim()) {
    const q = filters.q.trim().toLowerCase();
    out = out.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.publicId.toLowerCase().includes(q) ||
        (p.location?.toLowerCase().includes(q) ?? false) ||
        (p.accountCode?.toLowerCase().includes(q) ?? false),
    );
  }
  return out.sort((a, b) => {
    if (a.ldfYear !== b.ldfYear) return b.ldfYear - a.ldfYear;
    if (a.section !== b.section) return a.section.localeCompare(b.section);
    return a.publicId.localeCompare(b.publicId);
  });
};

export const getProjects = async (
  filters: ProjectFilters = {},
): Promise<ProjectRow[]> => {
  const fromDb = await loadProjectsFromDb();
  if (fromDb && fromDb.length > 0) {
    return applyFilters(fromDb, filters);
  }
  const seed = await loadSeed();
  return applyFilters(seed.projects.map(projectToRow), filters);
};

const seedPersonnel = async (): Promise<SeedPersonnel[]> => {
  const seed = await loadSeed();
  return seed.personnel.map((p) => ({ ...p, category: p.category ?? null }));
};

export const getPersonnel = async (): Promise<SeedPersonnel[]> => {
  const fromDb = await loadPersonnelFromDb();
  const list = fromDb ?? (await seedPersonnel());
  return list.filter((p) => p.isActive);
};

export const getAllPersonnel = async (): Promise<SeedPersonnel[]> => {
  const fromDb = await loadPersonnelFromDb();
  const list = fromDb ?? (await seedPersonnel());
  return [...list].sort((a, b) => a.displayName.localeCompare(b.displayName));
};
export const getAllowlist = async (): Promise<SeedAllowlist[]> => {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(allowlistTable)
      .orderBy(asc(allowlistTable.email));
    if (rows.length > 0) {
      return rows.map((r) => ({
        id: r.id,
        email: r.email,
        role: r.role,
        displayName: r.displayName,
        isActive: r.isActive,
      }));
    }
  }
  const seed = await loadSeed();
  const rows = seed.allowlist ?? [];
  return [...rows].sort((a, b) => a.email.localeCompare(b.email));
};

export const getAvailableYears = async (): Promise<number[]> => {
  const projects = await getProjects();
  return [...new Set(projects.map((p) => p.ldfYear))].sort((a, b) => a - b);
};
