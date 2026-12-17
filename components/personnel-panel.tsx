"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, X } from "lucide-react";
import {
  deactivatePersonnelAction,
  savePersonnelAction,
} from "@/app/actions/personnel";
import { PersonnelDrawer } from "@/components/personnel-drawer";
import { useAppRole } from "@/components/role-context";
import type { ProjectRow, SeedPersonnel } from "@/lib/data/types";
import { PERSONNEL_CATEGORY_LABELS } from "@/lib/process/assignment";
import { getAssignmentMetrics } from "@/lib/personnel/assignment-metrics";
import { cn } from "@/lib/utils";

type PersonnelPanelProps = {
  personnel: SeedPersonnel[];
  projects: ProjectRow[];
};

const blankPerson = (): SeedPersonnel => ({
  id: crypto.randomUUID(),
  displayName: "",
  category: null,
  notes: null,
  isActive: true,
});

const money = (n: number | null) => {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const PersonnelPanel = ({ personnel, projects }: PersonnelPanelProps) => {
  const router = useRouter();
  const { canEdit, can } = useAppRole();
  const canClassify = can("classify_personnel");
  const [rows, setRows] = useState(personnel);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [drawer, setDrawer] = useState<{
    person: SeedPersonnel;
    isNew: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [persistError, setPersistError] = useState<string | null>(null);

  useEffect(() => {
    setRows(personnel);
  }, [personnel]);

  const visible = useMemo(
    () =>
      rows
        .filter((p) =>
          categoryFilter === "all"
            ? true
            : categoryFilter === "none"
              ? !p.category
              : p.category === categoryFilter,
        )
        .sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return a.displayName.localeCompare(b.displayName);
        }),
    [rows, categoryFilter],
  );

  const unclassified = rows.filter((p) => p.isActive && !p.category).length;
  const columnCount = canEdit ? 6 : 5;

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Personnel
          </h2>
          <p className="text-sm text-[var(--portal-muted)]">
            Estimators and draftsmen the supervisor assigns to projects — not
            login accounts.
          </p>
          {unclassified > 0 ? (
            <p className="text-sm text-amber-700">
              {unclassified} active{" "}
              {unclassified === 1 ? "person has" : "people have"} no category
              and cannot be assigned
              {canClassify ? " until you set one." : " until a supervisor sets one."}
            </p>
          ) : null}
          {persistError ? (
            <p className="text-sm text-red-600" role="alert">
              {persistError}
            </p>
          ) : null}
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => setDrawer({ person: blankPerson(), isNew: true })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--portal-accent)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--portal-accent-hover)]"
          >
            <Plus className="size-4" />
            Add person
          </button>
        ) : null}
      </div>

      <div className="mb-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-9 rounded-md border border-[var(--portal-line)] bg-white px-2.5 text-sm"
          aria-label="Filter by category"
        >
          <option value="all">All categories</option>
          <option value="estimator">Estimators</option>
          <option value="draftsman">Draftsmen</option>
          <option value="none">Unclassified</option>
        </select>
      </div>

      <div className="min-w-0 overflow-x-auto rounded-xl border border-[var(--portal-line)]">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-[var(--portal-soft)] text-xs text-[var(--portal-muted)] uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Assigned</th>
              <th className="px-4 py-3 font-semibold">Pending</th>
              <th className="px-4 py-3 font-semibold">Done</th>
              {canEdit ? (
                <th className="px-4 py-3 font-semibold">Actions</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => {
              const m = getAssignmentMetrics(p.id, projects);
              const isExpanded = expandedIds.has(p.id);

              return (
                <Fragment key={p.id}>
                  <tr
                    className={cn(
                      "cursor-pointer border-t border-[var(--portal-line)] hover:bg-[var(--portal-row-hover)]",
                      !p.isActive && "opacity-60",
                    )}
                    aria-expanded={isExpanded}
                    tabIndex={0}
                    onClick={() => toggleExpanded(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        if (e.key === " ") e.preventDefault();
                        toggleExpanded(p.id);
                      }
                    }}
                  >
                    <td className="px-4 py-3 font-medium">{p.displayName}</td>
                    <td className="px-4 py-3">
                      {p.category ? (
                        PERSONNEL_CATEGORY_LABELS[p.category]
                      ) : (
                        <span className="text-xs text-amber-700">Unclassified</span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{m.assigned}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {m.pending}
                      {m.cancelledUnfinished > 0 ? (
                        <span
                          className="ml-1.5 text-xs text-[var(--portal-muted)]"
                          title="Cancelled before their task was done — not counted as backlog"
                        >
                          (+{m.cancelledUnfinished} cancelled)
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{m.done}</td>
                    {canEdit ? (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit ${p.displayName}`}
                            className="rounded p-1.5 text-[var(--portal-accent)] hover:bg-[var(--portal-soft)]"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrawer({ person: p, isNew: false });
                            }}
                          >
                            <Pencil className="size-4" />
                          </button>
                          {p.isActive ? (
                            <button
                              type="button"
                              aria-label={`Deactivate ${p.displayName}`}
                              disabled={saving}
                              className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (
                                  !window.confirm(
                                    `Deactivate ${p.displayName}? They will be hidden from assignment lists.`,
                                  )
                                ) {
                                  return;
                                }
                                setSaving(true);
                                setPersistError(null);
                                void deactivatePersonnelAction(p.id).then(
                                  (result) => {
                                    setSaving(false);
                                    if (!result.ok) {
                                      setPersistError(result.error);
                                      return;
                                    }
                                    setRows((prev) =>
                                      prev.map((r) =>
                                        r.id === result.person.id
                                          ? result.person
                                          : r,
                                      ),
                                    );
                                    router.refresh();
                                  },
                                );
                              }}
                            >
                              <X className="size-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                  {isExpanded ? (
                    <tr
                      key={`${p.id}-projects`}
                      className="border-t border-[var(--portal-line)] bg-[var(--portal-soft)]/40"
                    >
                      <td colSpan={columnCount} className="px-4 py-3">
                        {m.projects.length === 0 ? (
                          <p className="text-sm text-[var(--portal-muted)]">
                            No assigned projects.
                          </p>
                        ) : (
                          <div className="min-w-0 overflow-x-auto">
                            <table className="w-full min-w-[480px] text-left text-sm">
                            <thead>
                              <tr className="text-xs uppercase text-[var(--portal-muted)]">
                                <th className="py-1 pr-3 font-semibold">ID</th>
                                <th className="py-1 pr-3 font-semibold">
                                  Title
                                </th>
                                <th className="py-1 pr-3 font-semibold">
                                  Location
                                </th>
                                <th className="py-1 pr-3 font-semibold">
                                  Budget
                                </th>
                                <th className="py-1 font-semibold">Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {m.projects.map((proj) => (
                                <tr
                                  key={proj.id}
                                  className="border-t border-[var(--portal-line)]/60"
                                >
                                  <td className="py-2 pr-3 font-mono text-xs">
                                    {proj.publicId}
                                  </td>
                                  <td className="py-2 pr-3">
                                    <Link
                                      href={`/tracking?project=${encodeURIComponent(proj.publicId)}`}
                                      className="font-medium text-[var(--portal-accent)] hover:underline"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {proj.name}
                                    </Link>
                                  </td>
                                  <td className="py-2 pr-3 text-[var(--portal-muted)]">
                                    {proj.location ?? "—"}
                                  </td>
                                  <td className="py-2 pr-3 tabular-nums">
                                    {money(proj.approvedBudget)}
                                  </td>
                                  <td className="py-2">{proj.statusLabel}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-12 text-center text-[var(--portal-muted)]"
                >
                  No personnel yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {drawer ? (
        <PersonnelDrawer
          person={drawer.person}
          isNew={drawer.isNew}
          canEdit={canEdit}
          canClassify={canClassify}
          onClose={() => setDrawer(null)}
          onSave={(next) => {
            setSaving(true);
            setPersistError(null);
            void savePersonnelAction(next).then((result) => {
              setSaving(false);
              if (!result.ok) {
                setPersistError(result.error);
                return;
              }
              setRows((prev) => {
                const exists = prev.some((r) => r.id === result.person.id);
                if (exists) {
                  return prev.map((r) =>
                    r.id === result.person.id ? result.person : r,
                  );
                }
                return [...prev, result.person];
              });
              setDrawer(null);
              router.refresh();
            });
          }}
        />
      ) : null}
    </div>
  );
};
