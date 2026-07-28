"use client";

import type { ProjectRow } from "@/lib/data/types";

const STORAGE_KEY = "depw-ldf-projects-v1";

export type StoredProjectsPayload = {
  updatedAt: string;
  projects: ProjectRow[];
};

export const readStoredProjects = (): StoredProjectsPayload | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredProjectsPayload;
    if (!parsed?.projects || !Array.isArray(parsed.projects)) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const writeStoredProjects = (projects: ProjectRow[]): void => {
  if (typeof window === "undefined") return;
  const payload: StoredProjectsPayload = {
    updatedAt: new Date().toISOString(),
    projects,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  window.dispatchEvent(
    new CustomEvent("depw-projects-updated", { detail: payload }),
  );
};

export const clearStoredProjects = (): void => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new CustomEvent("depw-projects-updated", { detail: null }));
};
