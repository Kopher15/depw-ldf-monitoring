"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import {
  readStoredProjects,
  type StoredProjectsPayload,
} from "@/lib/client/project-store";
import type { ProjectRow } from "@/lib/data/types";
import { PLANS_POWE_DONE_CODE } from "@/lib/process/steps";

type YearAbc = { year: number; abcComplete: number; total: number };
type PersonnelMetric = {
  id: string;
  displayName: string;
  assigned: number;
  completed: number;
  avgDaysToPowe: number | null;
};

type DashboardClientProps = {
  initialProjects: ProjectRow[];
  initialPersonnel: Array<{
    id: string;
    displayName: string;
    isActive: boolean;
  }>;
  dataSource: "neon" | "seed";
};

const compute = (
  projects: ProjectRow[],
  personnel: DashboardClientProps["initialPersonnel"],
) => {
  const byYear = new Map<number, YearAbc>();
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
    .filter((p) => p.isActive)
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
        avgDaysToPowe: null as number | null,
      };
    })
    .filter((m) => m.assigned > 0)
    .sort((a, b) => b.assigned - a.assigned);

  const abcCompleteCount = projects.filter((p) => p.isAbcComplete).length;
  return {
    projectCount: projects.length,
    abcCompleteCount,
    ongoing: projects.length - abcCompleteCount,
    completionRate: projects.length
      ? Math.round((abcCompleteCount / projects.length) * 100)
      : 0,
    yearAbc: [...byYear.values()].sort((a, b) => a.year - b.year),
    personnelMetrics,
  };
};

export const DashboardClient = ({
  initialProjects,
  initialPersonnel,
  dataSource,
}: DashboardClientProps) => {
  const [projects, setProjects] = useState(initialProjects);
  const [usingLocalEdits, setUsingLocalEdits] = useState(false);

  useEffect(() => {
    const apply = (payload: StoredProjectsPayload | null) => {
      if (payload?.projects?.length) {
        setProjects(payload.projects);
        setUsingLocalEdits(true);
      } else {
        setProjects(initialProjects);
        setUsingLocalEdits(false);
      }
    };
    apply(readStoredProjects());
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<StoredProjectsPayload | null>).detail;
      apply(detail ?? readStoredProjects());
    };
    window.addEventListener("depw-projects-updated", onUpdate);
    return () => window.removeEventListener("depw-projects-updated", onUpdate);
  }, [initialProjects]);

  const metrics = useMemo(
    () => compute(projects, initialPersonnel),
    [projects, initialPersonnel],
  );

  return (
    <AppShell active="dashboard">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
        <div className="mb-6 space-y-1">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Dashboard
          </h2>
          <p className="text-sm text-[var(--portal-muted)]">
            {metrics.projectCount} Horizontal / Vertical / Other projects
            {dataSource === "neon"
              ? " · live from Neon"
              : usingLocalEdits
                ? " · includes your Tracking edits"
                : null}
          </p>
        </div>

        <section className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Total projects", value: metrics.projectCount },
            { label: "Endorsed to BAC", value: metrics.abcCompleteCount },
            { label: "Ongoing", value: metrics.ongoing },
            { label: "Completion rate", value: `${metrics.completionRate}%` },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface)] p-4"
            >
              <p className="text-xs tracking-wide text-[var(--portal-muted)] uppercase">
                {card.label}
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight">
                {card.value}
              </p>
            </div>
          ))}
        </section>

        <section className="mb-8">
          <h3 className="mb-3 text-sm font-semibold text-[var(--portal-muted)] uppercase">
            Projects endorsed to BAC by LDF year
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {metrics.yearAbc.map((y) => (
              <div
                key={y.year}
                className="rounded-xl border border-[var(--portal-line)] p-4"
              >
                <p className="text-sm text-[var(--portal-muted)]">LDF {y.year}</p>
                <p className="mt-1 text-2xl font-bold">
                  {y.abcComplete}
                  <span className="ml-2 text-sm font-normal text-[var(--portal-muted)]">
                    / {y.total}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold text-[var(--portal-muted)] uppercase">
            Assigned work by personnel
          </h3>
          {metrics.personnelMetrics.length === 0 ? (
            <p className="text-sm text-[var(--portal-muted)]">
              No personnel assignments yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--portal-line)]">
              <table className="min-w-full text-sm">
                <thead className="bg-[var(--portal-soft)] text-left text-xs tracking-wide text-[var(--portal-muted)] uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Personnel</th>
                    <th className="px-4 py-3 font-medium">Assigned</th>
                    <th className="px-4 py-3 font-medium">POWE done</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.personnelMetrics.map((m) => (
                    <tr
                      key={m.id}
                      className="border-t border-[var(--portal-line)]"
                    >
                      <td className="px-4 py-3 font-medium">{m.displayName}</td>
                      <td className="px-4 py-3">{m.assigned}</td>
                      <td className="px-4 py-3">{m.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
};
