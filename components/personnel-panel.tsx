"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { PersonnelDrawer } from "@/components/personnel-drawer";
import { useAppRole } from "@/components/role-context";
import type { SeedPersonnel } from "@/lib/data/types";
import { cn } from "@/lib/utils";

type PersonnelPanelProps = {
  personnel: SeedPersonnel[];
};

const blankPerson = (): SeedPersonnel => ({
  id: crypto.randomUUID(),
  displayName: "",
  notes: null,
  isActive: true,
});

export const PersonnelPanel = ({ personnel }: PersonnelPanelProps) => {
  const { canEdit } = useAppRole();
  const [rows, setRows] = useState(personnel);
  const [drawer, setDrawer] = useState<{
    person: SeedPersonnel;
    isNew: boolean;
  } | null>(null);

  useEffect(() => {
    setRows(personnel);
  }, [personnel]);

  const visible = useMemo(
    () =>
      [...rows].sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      }),
    [rows],
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Personnel
          </h2>
          <p className="text-sm text-[var(--portal-muted)]">
            POWE and Plans preparers used for assignment — not login accounts.
          </p>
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

      <div className="overflow-auto rounded-xl border border-[var(--portal-line)]">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead className="bg-[var(--portal-soft)] text-xs text-[var(--portal-muted)] uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Notes</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              {canEdit ? (
                <th className="px-4 py-3 font-semibold">Actions</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr
                key={p.id}
                className={cn(
                  "border-t border-[var(--portal-line)] hover:bg-[var(--portal-row-hover)]",
                  !p.isActive && "opacity-60",
                )}
              >
                <td className="px-4 py-3 font-medium">{p.displayName}</td>
                <td className="px-4 py-3 text-[var(--portal-muted)]">
                  {p.notes ?? "—"}
                </td>
                <td className="px-4 py-3">
                  {p.isActive ? "Active" : "Inactive"}
                </td>
                {canEdit ? (
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="text-sm font-medium text-[var(--portal-accent)] hover:underline"
                        onClick={() => setDrawer({ person: p, isNew: false })}
                      >
                        Edit
                      </button>
                      {p.isActive ? (
                        <button
                          type="button"
                          className="text-sm font-medium text-red-600 hover:underline"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Deactivate ${p.displayName}? They will be hidden from preparer lists.`,
                              )
                            ) {
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === p.id ? { ...r, isActive: false } : r,
                                ),
                              );
                            }
                          }}
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={canEdit ? 4 : 3}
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
          onClose={() => setDrawer(null)}
          onSave={(next) => {
            setRows((prev) => {
              const exists = prev.some((r) => r.id === next.id);
              if (exists) {
                return prev.map((r) => (r.id === next.id ? next : r));
              }
              return [...prev, next];
            });
            setDrawer(null);
          }}
        />
      ) : null}
    </div>
  );
};
