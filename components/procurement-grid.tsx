"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveProcurementAction } from "@/app/actions/procurement";
import { ProcurementClock } from "@/components/procurement-clock";
import { ProcurementDrawer } from "@/components/procurement-drawer";
import { useAppRole } from "@/components/role-context";
import type { ProjectRow } from "@/lib/data/types";
import { money, shortDate } from "@/lib/format";
import { HOLD_LABELS } from "@/lib/process/holds";
import {
  buildProcurementTimeline,
  getProcurementStatusLabel,
  PROCUREMENT_STEPS,
  type ProcurementCell,
} from "@/lib/process/procurement";
import { SECTION_LABELS } from "@/lib/process/steps";
import { recomputeRow } from "@/lib/process/status";
import { cn } from "@/lib/utils";

const ID_W = 108;
const NAME_W = 220;
const PCT_W = 64;

const filterSelect =
  "h-9 rounded-md border border-[var(--portal-line)] bg-white px-2.5 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-accent)]";

type ProcurementGridProps = {
  projects: ProjectRow[];
  focusPublicId?: string;
};

type Row = {
  project: ProjectRow;
  cells: ProcurementCell[];
  statusLabel: string;
  overdue: boolean;
};

const toRow = (project: ProjectRow): Row => {
  const cells = buildProcurementTimeline({
    ...project,
    procurementByCode: project.procurementByCode,
  });
  return {
    project,
    cells,
    statusLabel: getProcurementStatusLabel(project),
    overdue: cells.some((c) => c.state === "current" && (c.daysLeft ?? 0) < 0),
  };
};

export const ProcurementGrid = ({ projects, focusPublicId }: ProcurementGridProps) => {
  const router = useRouter();
  const { can } = useAppRole();
  const canEdit = can("edit_procurement");
  const [list, setList] = useState(projects);
  const [prevProjects, setPrevProjects] = useState(projects);
  if (projects !== prevProjects) {
    setPrevProjects(projects);
    setList(projects);
  }
  const [year, setYear] = useState("all");
  const [section, setSection] = useState("all");
  const [stage, setStage] = useState("all");
  const [q, setQ] = useState("");
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(focusPublicId ?? null);
  const focusDone = useRef<string | null>(null);

  const rows = useMemo(() => list.map(toRow), [list]);
  const years = useMemo(
    () => [...new Set(list.map((p) => p.ldfYear))].sort((a, b) => b - a),
    [list],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter(({ project: p, cells, overdue }) => {
        if (year !== "all" && p.ldfYear !== Number(year)) return false;
        if (section !== "all" && p.section !== section) return false;
        if (stage === "overdue" && !overdue) return false;
        if (stage === "hold" && !p.holdReason) return false;
        if (stage === "ntp" && !p.isNtpIssued) return false;
        if (stage.startsWith("step:")) {
          const current = cells.find((c) => c.state === "current");
          if (current?.code !== stage.slice(5)) return false;
        }
        if (needle) {
          const hay = [p.publicId, p.name, p.location, p.powePreparerName, p.remarks]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
        return (b.project.endorsedToBacAt ?? "").localeCompare(
          a.project.endorsedToBacAt ?? "",
        );
      });
  }, [rows, year, section, stage, q]);

  useEffect(() => {
    if (!focusPublicId || focusDone.current === focusPublicId) return;
    const el = document.querySelector(`[data-public-id="${CSS.escape(focusPublicId)}"]`);
    if (!(el instanceof HTMLElement)) return;
    focusDone.current = focusPublicId;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlight(focusPublicId);
    const t = window.setTimeout(() => setHighlight(null), 2500);
    return () => window.clearTimeout(t);
  }, [focusPublicId, filtered]);

  const overdueCount = rows.filter((r) => r.overdue).length;
  const drawerProject = list.find((p) => p.id === drawerId) ?? null;

  const stickyCell = (isHighlighted: boolean) =>
    cn(
      "sticky z-20 border-b border-r border-[var(--portal-line)]",
      isHighlighted
        ? "bg-[var(--portal-accent-soft)]"
        : "bg-[var(--portal-surface)] group-hover:bg-[var(--portal-row-hover)]",
    );
  const headCell =
    "sticky top-0 z-30 border-b border-[var(--portal-line)] bg-[var(--portal-surface)] px-3 py-3 text-left text-xs font-semibold text-[var(--portal-muted)]";

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="shrink-0 space-y-4 px-4 pt-5 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Procurement</h2>
          <p className="text-sm text-[var(--portal-muted)]">
            {filtered.length} projects endorsed to BAC
            {overdueCount > 0 ? (
              <span className="text-red-600"> · {overdueCount} past a statutory limit</span>
            ) : null}
            {saving ? " · Saving…" : null}
          </p>
          <p className="text-xs text-[var(--portal-muted)]">
            Limits follow the 2016 IRR of RA 9184 for infrastructure (LGU), counted in
            calendar days from the previous stage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--portal-line)] bg-[var(--portal-soft)]/50 p-3">
          <select className={filterSelect} value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="all">Year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            className={filterSelect}
            value={section}
            onChange={(e) => setSection(e.target.value)}
          >
            <option value="all">Section</option>
            <option value="horizontal">Horizontal</option>
            <option value="vertical">Vertical</option>
            <option value="other">Other structures</option>
          </select>
          <select
            className={cn(filterSelect, "max-w-[220px]")}
            value={stage}
            onChange={(e) => setStage(e.target.value)}
          >
            <option value="all">Stage</option>
            <option value="overdue">Overdue</option>
            <option value="hold">On hold</option>
            <option value="ntp">NTP issued</option>
            {PROCUREMENT_STEPS.map((s) => (
              <option key={s.code} value={`step:${s.code}`}>
                At: {s.label}
              </option>
            ))}
          </select>
          <input
            className={cn(filterSelect, "min-w-0 flex-1 basis-full sm:basis-auto sm:min-w-[180px]")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search…"
          />
          <button
            type="button"
            className="h-9 px-2 text-sm text-[var(--portal-accent)] hover:underline"
            onClick={() => {
              setYear("all");
              setSection("all");
              setStage("all");
              setQ("");
            }}
          >
            Clear
          </button>
        </div>
      </div>

      <div className="relative mt-3 min-h-0 min-w-0 flex-1 px-4 pb-4 sm:px-6">
        <div className="h-full min-w-0 overflow-auto overscroll-contain rounded-lg border border-[var(--portal-line)]">
          <table className="w-max min-w-full border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                <th className={cn(headCell, "z-40 border-r")} style={{ left: 0, width: ID_W, minWidth: ID_W }}>
                  Project ID
                </th>
                <th
                  className={cn(headCell, "z-40 border-r")}
                  style={{ left: ID_W, width: NAME_W, minWidth: NAME_W, maxWidth: NAME_W }}
                >
                  Program / Project
                </th>
                <th
                  className={cn(headCell, "z-40 border-r-2")}
                  style={{ left: ID_W + NAME_W, width: PCT_W, minWidth: PCT_W }}
                >
                  %
                </th>
                <th className={headCell}>Year</th>
                <th className={headCell}>Section</th>
                <th className={headCell}>Location</th>
                <th className={headCell}>ABC</th>
                <th className={headCell}>Estimator</th>
                <th className={headCell}>Endorsed</th>
                <th className={headCell}>Status</th>
                {PROCUREMENT_STEPS.map((s) => (
                  <th
                    key={s.code}
                    className={cn(headCell, "min-w-[7.5rem] max-w-[9.5rem] align-bottom text-[10px] leading-tight")}
                    title={s.rule}
                  >
                    {s.label}
                  </th>
                ))}
                <th className={headCell}>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ project: p, cells, statusLabel, overdue }) => {
                const isHighlighted = highlight === p.publicId;
                return (
                  <tr
                    key={p.id}
                    data-public-id={p.publicId}
                    className={cn(
                      "group cursor-pointer",
                      isHighlighted
                        ? "bg-[var(--portal-accent-soft)] ring-2 ring-inset ring-[var(--portal-accent)]"
                        : "hover:bg-[var(--portal-row-hover)]",
                    )}
                    onClick={() => {
                      setSaveError(null);
                      setDrawerId(p.id);
                    }}
                  >
                    <td
                      className={cn(stickyCell(isHighlighted), "px-3 py-3 font-mono text-xs")}
                      style={{ left: 0, width: ID_W, minWidth: ID_W }}
                    >
                      {p.publicId}
                    </td>
                    <td
                      className={cn(stickyCell(isHighlighted), "px-3 py-3 font-medium")}
                      style={{ left: ID_W, width: NAME_W, minWidth: NAME_W, maxWidth: NAME_W }}
                    >
                      {p.name}
                    </td>
                    <td
                      className={cn(stickyCell(isHighlighted), "border-r-2 px-2 py-3 text-center font-semibold")}
                      style={{ left: ID_W + NAME_W, width: PCT_W, minWidth: PCT_W }}
                    >
                      {p.procurementPercent}%
                    </td>
                    <td className="border-b border-[var(--portal-line)] px-3 py-3">{p.ldfYear}</td>
                    <td className="border-b border-[var(--portal-line)] px-3 py-3">
                      {SECTION_LABELS[p.section] ?? p.section}
                    </td>
                    <td className="border-b border-[var(--portal-line)] px-3 py-3">
                      {p.location ?? "—"}
                    </td>
                    <td className="border-b border-[var(--portal-line)] px-3 py-3 text-right whitespace-nowrap">
                      {money(p.approvedBudget)}
                    </td>
                    <td className="border-b border-[var(--portal-line)] px-3 py-3 whitespace-nowrap">
                      {p.powePreparerName ?? "—"}
                    </td>
                    <td className="border-b border-[var(--portal-line)] px-3 py-3 text-xs whitespace-nowrap">
                      {shortDate(p.endorsedToBacAt)}
                    </td>
                    <td className="border-b border-[var(--portal-line)] px-3 py-3 text-xs">
                      <span
                        className={cn(
                          p.holdReason && "text-amber-700",
                          p.isNtpIssued && "font-medium text-emerald-700",
                          overdue && "font-medium text-red-600",
                        )}
                      >
                        {p.holdReason ? HOLD_LABELS[p.holdReason] : statusLabel}
                      </span>
                    </td>
                    {cells.map((cell) => (
                      <td
                        key={cell.code}
                        className={cn(
                          "border-b border-[var(--portal-line)] px-2 py-3 text-center",
                          cell.state === "current" &&
                            (cell.daysLeft ?? 0) < 0 &&
                            "bg-red-50/70",
                        )}
                      >
                        <ProcurementClock cell={cell} compact />
                      </td>
                    ))}
                    <td className="max-w-[220px] border-b border-[var(--portal-line)] px-3 py-3 text-xs text-[var(--portal-muted)]">
                      {p.remarks ?? "—"}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={40} className="px-4 py-12 text-center text-[var(--portal-muted)]">
                    {rows.length === 0
                      ? "No projects endorsed to BAC yet. Endorse a project from Planning once it reaches ABC Done."
                      : "No projects match these filters."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {drawerProject ? (
        <ProcurementDrawer
          key={drawerProject.id}
          project={drawerProject}
          canEdit={canEdit}
          saving={saving}
          error={saveError}
          onClose={() => setDrawerId(null)}
          onSave={(input) => {
            setSaving(true);
            setSaveError(null);
            void saveProcurementAction(input).then((result) => {
              setSaving(false);
              if (!result.ok) {
                setSaveError(result.error);
                return;
              }
              setList((prev) =>
                prev.map((p) =>
                  p.id === input.projectId
                    ? recomputeRow({
                        ...p,
                        ...input.flags,
                        holdReason: input.holdReason,
                        procurementCompletions: input.completions,
                      })
                    : p,
                ),
              );
              setDrawerId(null);
              router.refresh();
            });
          }}
        />
      ) : null}
    </div>
  );
};
