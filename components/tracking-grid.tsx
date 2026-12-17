"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { ProjectDrawer } from "@/components/project-drawer";
import { useAppRole } from "@/components/role-context";
import {
  deleteProjectAction,
  saveProjectAction,
} from "@/app/actions/projects";
import { endorseToBacAction } from "@/app/actions/procurement";
import { createBlankProject } from "@/lib/data/blank-project";
import { isUnassigned } from "@/lib/process/assignment";
import { HOLD_LABELS } from "@/lib/process/holds";
import { PROCESS_STEPS, SECTION_LABELS } from "@/lib/process/steps";
import {
  getProjectStatusLabel,
  getProjectStatusValue,
  recomputeRow,
  STATUS_OPTIONS,
} from "@/lib/process/status";
import type { ProjectRow, SeedPersonnel } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const ID_W = 108;
const NAME_W = 220;
const PCT_W = 64;
const FREEZE_2 = ID_W;
const FREEZE_3 = ID_W + NAME_W;

const money = (n: number | null) => {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const shortDate = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

type ColKey =
  | "projectId"
  | "name"
  | "percent"
  | "year"
  | "section"
  | "location"
  | "approvedBudget"
  | "poweAmount"
  | "powePreparer"
  | "plansPreparer"
  | "status"
  | "remarks"
  | `step:${string}`;

type SortState = { key: ColKey; dir: "asc" | "desc" };

const getSortValue = (p: ProjectRow, key: ColKey): string | number => {
  if (key.startsWith("step:")) {
    const code = key.slice(5);
    if (p.completionByCode[code]) return 2;
    if (p.currentStepCode === code) return 1;
    return 0;
  }
  switch (key) {
    case "projectId":
      return p.publicId.toLowerCase();
    case "name":
      return p.name.toLowerCase();
    case "percent":
      return p.percentComplete;
    case "year":
      return p.ldfYear;
    case "section":
      return p.section;
    case "location":
      return (p.location ?? "").toLowerCase();
    case "approvedBudget":
      return Number(p.approvedBudget ?? -1);
    case "poweAmount":
      return Number(p.poweAmount ?? -1);
    case "powePreparer":
      return (p.powePreparerName ?? "").toLowerCase();
    case "plansPreparer":
      return (p.plansPreparerName ?? "").toLowerCase();
    case "status":
      return getProjectStatusLabel(p).toLowerCase();
    case "remarks":
      return (p.remarks ?? "").toLowerCase();
    default:
      return "";
  }
};

const filterSelect =
  "h-9 rounded-md border border-[var(--portal-line)] bg-white px-2.5 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-accent)]";

const SortMark = ({ dir }: { dir: "asc" | "desc" | null }) => (
  <span
    className={cn(
      "inline-block text-[8px] leading-none",
      dir ? "text-[var(--portal-accent)]" : "text-[var(--portal-muted)] opacity-45",
    )}
    aria-hidden
  >
    {dir === "asc" ? "▲" : dir === "desc" ? "▼" : "▼"}
  </span>
);

type TrackingGridProps = {
  projects: ProjectRow[];
  years: number[];
  personnel: SeedPersonnel[];
  focusPublicId?: string;
  initialUnassigned?: boolean;
  /** Open the assignment form for focusPublicId (supervisor alert link). */
  openAssign?: boolean;
};

export const TrackingGrid = ({
  projects,
  years,
  personnel,
  focusPublicId,
  initialUnassigned = false,
  openAssign = false,
}: TrackingGridProps) => {
  const router = useRouter();
  const { canEdit, can } = useAppRole();
  const canAssign = can("assign_personnel");
  const canEndorse = can("endorse_bac");
  const [rows, setRows] = useState(projects.map(recomputeRow));
  const [year, setYear] = useState("all");
  const [section, setSection] = useState("all");
  const [location, setLocation] = useState("all");
  const [preparer, setPreparer] = useState("all");
  const [status, setStatus] = useState("all");
  const [assignment, setAssignment] = useState(
    initialUnassigned ? "unassigned" : "all",
  );
  const [prevUnassigned, setPrevUnassigned] = useState(initialUnassigned);
  if (initialUnassigned !== prevUnassigned) {
    setPrevUnassigned(initialUnassigned);
    if (initialUnassigned) setAssignment("unassigned");
  }
  const [focusAssignment, setFocusAssignment] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [menu, setMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<"edit" | "view" | "create">(
    "view",
  );
  const [draftNew, setDraftNew] = useState<ProjectRow | null>(null);
  const [highlightPublicId, setHighlightPublicId] = useState<string | null>(
    focusPublicId ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [persistError, setPersistError] = useState<string | null>(null);
  // Always freeze Project ID → % while the sheet can scroll horizontally.
  const freezeCols = true;
  const menuRef = useRef<HTMLDivElement>(null);
  const focusDone = useRef(false);

  useEffect(() => {
    setRows(projects.map(recomputeRow));
  }, [projects]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const locations = useMemo(() => {
    const set = new Set<string>();
    for (const p of rows) {
      if (p.location?.trim()) set.add(p.location.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const preparers = useMemo(() => {
    const names = new Set<string>();
    for (const p of rows) {
      if (p.powePreparerName) names.add(p.powePreparerName);
      if (p.plansPreparerName) names.add(p.plansPreparerName);
    }
    return [...names].sort();
  }, [rows]);

  const filteredSorted = useMemo(() => {
    let list = rows.filter((p) => {
      if (year !== "all" && p.ldfYear !== Number(year)) return false;
      if (section !== "all" && p.section !== section) return false;
      if (location !== "all" && (p.location ?? "").trim() !== location) {
        return false;
      }
      if (preparer !== "all") {
        if (
          p.powePreparerName !== preparer &&
          p.plansPreparerName !== preparer
        ) {
          return false;
        }
      }
      if (status !== "all" && getProjectStatusValue(p) !== status) return false;
      if (assignment === "unassigned" && !isUnassigned(p)) return false;
      if (assignment === "endorsed" && !p.isEndorsed) return false;
      if (q.trim()) {
        const needle = q.trim().toLowerCase();
        const hay = [
          p.publicId,
          p.name,
          p.location,
          p.powePreparerName,
          p.plansPreparerName,
          p.remarks,
          getProjectStatusLabel(p),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    if (sort) {
      list = [...list].sort((a, b) => {
        const av = getSortValue(a, sort.key);
        const bv = getSortValue(b, sort.key);
        let cmp = 0;
        if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
        else
          cmp = String(av).localeCompare(String(bv), undefined, {
            numeric: true,
          });
        return sort.dir === "asc" ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, year, section, location, preparer, status, assignment, q, sort]);

  const assignOpenedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!openAssign || !focusPublicId || !canAssign) return;
    if (assignOpenedFor.current === focusPublicId) return;
    const target = rows.find((r) => r.publicId === focusPublicId);
    if (!target) return;
    assignOpenedFor.current = focusPublicId;
    setDrawerId(target.id);
    setDrawerMode(canEdit ? "edit" : "view");
    setFocusAssignment(true);
  }, [openAssign, focusPublicId, canAssign, canEdit, rows]);

  const endorse = (target: ProjectRow) => {
    if (
      !window.confirm(
        `Endorse ${target.publicId} to BAC? Its planning checklist will be frozen and it will move to the Procurement sheet.`,
      )
    ) {
      return;
    }
    setSaving(true);
    setPersistError(null);
    void endorseToBacAction(target.id).then((result) => {
      setSaving(false);
      if (!result.ok) {
        setPersistError(result.error);
        return;
      }
      setRows((prev) =>
        prev.map((r) =>
          r.id === target.id
            ? recomputeRow({ ...r, endorsedToBacAt: result.endorsedToBacAt })
            : r,
        ),
      );
      router.refresh();
    });
  };

  useEffect(() => {
    if (!focusPublicId || focusDone.current) return;
    const el = document.querySelector(
      `[data-public-id="${CSS.escape(focusPublicId)}"]`,
    );
    if (!(el instanceof HTMLElement)) return;
    focusDone.current = true;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlightPublicId(focusPublicId);
    const t = window.setTimeout(() => setHighlightPublicId(null), 2500);
    return () => window.clearTimeout(t);
  }, [focusPublicId, filteredSorted]);

  const toggleSort = (key: ColKey) => {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  };

  const SortHeader = ({
    label,
    col,
    stickyLeft,
    stickyWidth,
    className,
    compact,
    wrap,
  }: {
    label: string;
    col: ColKey;
    stickyLeft?: number;
    stickyWidth?: number;
    className?: string;
    compact?: boolean;
    wrap?: boolean;
  }) => {
    const active = sort?.key === col ? sort.dir : null;
    const freeze = freezeCols && stickyLeft !== undefined;
    return (
      <th
        className={cn(
          "sticky top-0 z-30 border-b border-[var(--portal-line)] bg-[var(--portal-surface)] px-3 py-3 text-left font-semibold text-[var(--portal-muted)]",
          freeze && "z-40 border-r",
          className,
        )}
        style={
          stickyWidth !== undefined
            ? {
                ...(freeze ? { left: stickyLeft } : {}),
                width: stickyWidth,
                minWidth: stickyWidth,
                maxWidth: stickyWidth,
              }
            : undefined
        }
      >
        <button
          type="button"
          onClick={() => toggleSort(col)}
          className={cn(
            "inline-flex max-w-full items-start gap-1 hover:text-[var(--portal-ink)]",
            wrap ? "text-left" : "items-center",
            active && "text-[var(--portal-ink)]",
            compact ? "text-[10px] leading-tight" : "text-xs",
          )}
        >
          <span className={wrap ? "whitespace-normal break-words" : "truncate"}>
            {label}
          </span>
          <SortMark dir={active} />
        </button>
      </th>
    );
  };

  const colStyle = (width: number, left?: number): CSSProperties => ({
    ...(freezeCols && left !== undefined ? { left } : {}),
    width,
    minWidth: width,
    maxWidth: width,
  });

  const drawerProject =
    drawerMode === "create"
      ? draftNew
      : (rows.find((p) => p.id === drawerId) ?? null);

  const openCreate = () => {
    const blank = createBlankProject(rows, {
      ldfYear:
        year !== "all"
          ? Number(year)
          : (years[years.length - 1] ?? new Date().getFullYear()),
      section:
        section === "vertical" ||
        section === "horizontal" ||
        section === "other"
          ? section
          : "horizontal",
    });
    setDraftNew(blank);
    setDrawerId(blank.id);
    setDrawerMode("create");
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="shrink-0 space-y-4 px-4 pt-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Planning
            </h2>
            <p className="text-sm text-[var(--portal-muted)]">
              {filteredSorted.length} projects
              {saving ? " · Saving…" : null}
            </p>
            {persistError ? (
              <p className="mt-1 text-sm text-red-600" role="alert">
                {persistError}
              </p>
            ) : null}
          </div>
          {canEdit ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--portal-accent)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--portal-accent-hover)]"
            >
              <Plus className="size-4" />
              Add project
            </button>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-[var(--portal-line)] bg-[var(--portal-soft)]/50 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className={filterSelect}
              value={year}
              onChange={(e) => setYear(e.target.value)}
            >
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
              className={cn(filterSelect, "max-w-[160px]")}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              <option value="all">Location</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
            <select
              className={cn(filterSelect, "max-w-[160px]")}
              value={preparer}
              onChange={(e) => setPreparer(e.target.value)}
            >
              <option value="all">Personnel</option>
              {preparers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              className={cn(filterSelect, "max-w-[200px]")}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">Status</option>
              {STATUS_OPTIONS.filter((o) => o.kind !== "hold").map((o) => (
                <option
                  key={o.value}
                  value={o.kind === "step" ? `step:${o.value}` : o.value}
                >
                  {o.label}
                </option>
              ))}
              {STATUS_OPTIONS.filter((o) => o.kind === "hold").map((o) => (
                <option key={o.value} value={`hold:${o.value}`}>
                  {o.label}
                </option>
              ))}
            </select>
            <select
              className={cn(
                filterSelect,
                assignment === "unassigned" && "border-amber-400 bg-amber-50",
              )}
              value={assignment}
              onChange={(e) => setAssignment(e.target.value)}
            >
              <option value="all">Assignment</option>
              <option value="unassigned">Unassigned (no estimator)</option>
              <option value="endorsed">Endorsed to BAC</option>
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
                setLocation("all");
                setPreparer("all");
                setStatus("all");
                setAssignment("all");
                setQ("");
              }}
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      <div className="relative mt-3 min-h-0 min-w-0 flex-1 px-4 pb-4 sm:px-6">
        <div className="h-full min-w-0 overflow-x-auto overflow-y-auto overscroll-contain rounded-lg border border-[var(--portal-line)] [-webkit-overflow-scrolling:touch] touch-pan-x touch-pan-y">
          <table className="w-max min-w-full border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                <SortHeader
                  label="Project ID"
                  col="projectId"
                  stickyLeft={0}
                  stickyWidth={ID_W}
                />
                <SortHeader
                  label="Program / Project"
                  col="name"
                  stickyLeft={FREEZE_2}
                  stickyWidth={NAME_W}
                />
                <SortHeader
                  label="%"
                  col="percent"
                  stickyLeft={FREEZE_3}
                  stickyWidth={PCT_W}
                  className="border-r-2"
                />
                <SortHeader label="Year" col="year" />
                <SortHeader label="Section" col="section" />
                <SortHeader label="Location" col="location" />
                <SortHeader label="Approved Budget" col="approvedBudget" />
                <SortHeader label="POWE Amount" col="poweAmount" />
                <SortHeader label="Estimator" col="powePreparer" />
                <SortHeader label="Draftsman" col="plansPreparer" />
                <SortHeader label="Status" col="status" />
                {PROCESS_STEPS.map((step) => (
                  <SortHeader
                    key={step.code}
                    label={step.label}
                    col={`step:${step.code}`}
                    compact
                    wrap
                    className="min-w-[7.5rem] max-w-[9.5rem] align-bottom"
                  />
                ))}
                <SortHeader label="Remarks" col="remarks" />
              </tr>
            </thead>
            <tbody>
              {filteredSorted.map((p) => {
                const isHighlighted = highlightPublicId === p.publicId;
                const stickyCellBg = isHighlighted
                  ? "bg-[var(--portal-accent-soft)]"
                  : "bg-[var(--portal-surface)] group-hover:bg-[var(--portal-row-hover)]";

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
                  onClick={(e) => {
                    setMenu({
                      id: p.id,
                      x: Math.min(e.clientX, window.innerWidth - 160),
                      y: Math.min(e.clientY, window.innerHeight - 120),
                    });
                  }}
                >
                  <td
                    className={cn(
                      "border-b border-r border-[var(--portal-line)] px-3 py-3 font-mono text-xs",
                      freezeCols && "sticky left-0 z-20",
                      stickyCellBg,
                    )}
                    style={colStyle(ID_W, 0)}
                  >
                    {p.publicId}
                  </td>
                  <td
                    className={cn(
                      "border-b border-r border-[var(--portal-line)] px-3 py-3",
                      freezeCols && "sticky z-20",
                      stickyCellBg,
                    )}
                    style={colStyle(NAME_W, FREEZE_2)}
                  >
                    <div className="font-medium">{p.name}</div>
                  </td>
                  <td
                    className={cn(
                      "border-b border-r-2 border-[var(--portal-line)] px-2 py-3 text-center font-semibold",
                      freezeCols && "sticky z-20",
                      stickyCellBg,
                    )}
                    style={colStyle(PCT_W, FREEZE_3)}
                  >
                    {p.percentComplete}%
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3">
                    {p.ldfYear}
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3 capitalize">
                    {SECTION_LABELS[p.section] ?? p.section}
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3">
                    {p.location ?? "—"}
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3 text-right whitespace-nowrap">
                    {money(p.approvedBudget)}
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3 text-right whitespace-nowrap">
                    {money(p.poweAmount)}
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3 whitespace-nowrap">
                    {p.powePreparerName ??
                      (isUnassigned(p) ? (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                          Unassigned
                        </span>
                      ) : (
                        "—"
                      ))}
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3 whitespace-nowrap">
                    {p.plansPreparerId && p.plansPreparerId === p.powePreparerId
                      ? "Same as estimator"
                      : (p.plansPreparerName ?? "—")}
                  </td>
                  <td className="border-b border-[var(--portal-line)] px-3 py-3 text-xs">
                    {p.holdReason ? (
                      <span className="text-amber-700">
                        {HOLD_LABELS[p.holdReason]}
                      </span>
                    ) : (
                      getProjectStatusLabel(p)
                    )}
                    {p.isEndorsed ? (
                      <div className="mt-0.5 text-[10px] font-medium text-emerald-700">
                        Endorsed to BAC {shortDate(p.endorsedToBacAt)}
                      </div>
                    ) : null}
                  </td>
                  {PROCESS_STEPS.map((step) => {
                    const at = p.completionByCode[step.code];
                    const isCurrent = p.currentStepCode === step.code;
                    return (
                      <td
                        key={step.code}
                        className="border-b border-[var(--portal-line)] px-2 py-3 text-center text-xs"
                      >
                        {at ? (
                          <div>
                            <div className="font-medium text-emerald-700">
                              Done
                            </div>
                            <div className="text-[10px] text-[var(--portal-muted)]">
                              {shortDate(at)}
                            </div>
                          </div>
                        ) : isCurrent ? (
                          <span className="font-medium text-[var(--portal-accent)]">
                            Current
                          </span>
                        ) : (
                          <span className="text-[var(--portal-muted)]">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="max-w-[220px] border-b border-[var(--portal-line)] px-3 py-3 text-xs text-[var(--portal-muted)]">
                    {p.remarks ?? "—"}
                  </td>
                </tr>
                );
              })}
              {filteredSorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={40}
                    className="px-4 py-12 text-center text-[var(--portal-muted)]"
                  >
                    No projects match these filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {menu ? (
        <div
          ref={menuRef}
          className="fixed z-50 min-w-[140px] overflow-hidden rounded-lg border border-[var(--portal-line)] bg-white py-1 shadow-xl"
          style={{ left: menu.x, top: menu.y }}
        >
          <button
            type="button"
            className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--portal-soft)]"
            onClick={() => {
              setDrawerId(menu.id);
              setDrawerMode(canEdit ? "edit" : "view");
              setMenu(null);
            }}
          >
            {canEdit ? "Edit" : "View"}
          </button>
          {(() => {
            const target = rows.find((r) => r.id === menu.id);
            if (!target) return null;
            if (target.isEndorsed) {
              return (
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--portal-soft)]"
                  onClick={() => {
                    setMenu(null);
                    router.push(
                      `/procurement?project=${encodeURIComponent(target.publicId)}`,
                    );
                  }}
                >
                  Open in Procurement
                </button>
              );
            }
            if (!canEndorse || !target.isAbcComplete) return null;
            return (
              <button
                type="button"
                disabled={saving}
                className="block w-full px-3 py-2 text-left text-sm font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                onClick={() => {
                  setMenu(null);
                  endorse(target);
                }}
              >
                Endorse to BAC
              </button>
            );
          })()}
          <button
            type="button"
            disabled={!canEdit}
            className={cn(
              "block w-full px-3 py-2 text-left text-sm",
              canEdit
                ? "text-red-600 hover:bg-red-50"
                : "cursor-not-allowed text-[var(--portal-muted)] opacity-50",
            )}
            onClick={() => {
              if (!canEdit || saving) return;
              const target = rows.find((r) => r.id === menu.id);
              if (
                target &&
                window.confirm(`Delete project ${target.publicId}?`)
              ) {
                setSaving(true);
                setPersistError(null);
                void deleteProjectAction(target.id).then((result) => {
                  setSaving(false);
                  if (!result.ok) {
                    setPersistError(result.error);
                    return;
                  }
                  setRows((prev) => prev.filter((r) => r.id !== target.id));
                  router.refresh();
                });
              }
              setMenu(null);
            }}
          >
            Delete
          </button>
        </div>
      ) : null}

      {drawerProject ? (
        <ProjectDrawer
          project={drawerProject}
          personnel={personnel}
          siblingProjects={rows}
          isNew={drawerMode === "create"}
          canEdit={
            canEdit && (drawerMode === "edit" || drawerMode === "create")
          }
          canAssign={canAssign && drawerMode !== "view"}
          focusAssignment={focusAssignment}
          onClose={() => {
            setDrawerId(null);
            setDraftNew(null);
            setDrawerMode("view");
            setFocusAssignment(false);
          }}
          onSave={(next) => {
            const saved = recomputeRow(next);
            setSaving(true);
            setPersistError(null);
            void saveProjectAction(saved).then((result) => {
              setSaving(false);
              if (!result.ok) {
                setPersistError(result.error);
                return;
              }
              const persisted = recomputeRow(result.project);
              if (drawerMode === "create") {
                setRows((prev) => [persisted, ...prev]);
              } else {
                setRows((prev) =>
                  prev.map((r) => (r.id === persisted.id ? persisted : r)),
                );
              }
              setDrawerId(null);
              setDraftNew(null);
              setDrawerMode("view");
              setFocusAssignment(false);
              router.refresh();
            });
          }}
        />
      ) : null}
    </div>
  );
};
