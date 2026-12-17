"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import {
  deactivateAllowlistAction,
  saveAllowlistAction,
} from "@/app/actions/allowlist";
import { AccessDrawer } from "@/components/access-drawer";
import { useAppRole } from "@/components/role-context";
import { ROLE_LABELS } from "@/lib/auth/access";
import type { SeedAllowlist } from "@/lib/data/types";
import { cn } from "@/lib/utils";

type AccessPanelProps = {
  allowlist: SeedAllowlist[];
};

const blankEntry = (): SeedAllowlist => ({
  id: crypto.randomUUID(),
  email: "",
  role: "division_head",
  displayName: null,
  isActive: true,
});

const roleLabel = (role: SeedAllowlist["role"]) => ROLE_LABELS[role];

export const AccessPanel = ({ allowlist }: AccessPanelProps) => {
  const router = useRouter();
  const { can } = useAppRole();
  const canEdit = can("manage_access");
  const canManageSupervisors = can("manage_supervisors");
  const canChange = (u: SeedAllowlist) =>
    u.role !== "supervisor" || canManageSupervisors;
  const [rows, setRows] = useState(allowlist);
  const [drawer, setDrawer] = useState<{
    entry: SeedAllowlist;
    isNew: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [persistError, setPersistError] = useState<string | null>(null);

  useEffect(() => {
    setRows(allowlist);
  }, [allowlist]);

  const visible = useMemo(
    () =>
      [...rows].sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.email.localeCompare(b.email);
      }),
    [rows],
  );

  const existingEmails = useMemo(
    () => rows.map((r) => r.email.trim().toLowerCase()),
    [rows],
  );

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Access
          </h2>
          <p className="max-w-2xl text-sm text-[var(--portal-muted)]">
            Google sign-in is limited to these emails. Username syncs from the
            Google display name after first login.
          </p>
          {persistError ? (
            <p className="text-sm text-red-600" role="alert">
              {persistError}
            </p>
          ) : null}
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => setDrawer({ entry: blankEntry(), isNew: true })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--portal-accent)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--portal-accent-hover)]"
          >
            <Plus className="size-4" />
            Add user
          </button>
        ) : null}
      </div>

      <div className="min-w-0 overflow-x-auto rounded-xl border border-[var(--portal-line)]">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-[var(--portal-soft)] text-xs text-[var(--portal-muted)] uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Username</th>
              <th className="px-4 py-3 font-semibold">Gmail</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              {canEdit ? (
                <th className="px-4 py-3 font-semibold">Actions</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {visible.map((u) => (
              <tr
                key={u.id}
                className={cn(
                  "border-t border-[var(--portal-line)] hover:bg-[var(--portal-row-hover)]",
                  !u.isActive && "opacity-60",
                )}
              >
                <td className="px-4 py-3 font-medium">
                  {u.displayName?.trim() || "—"}
                </td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{roleLabel(u.role)}</td>
                <td className="px-4 py-3">
                  {u.isActive ? "Active" : "Inactive"}
                </td>
                {canEdit && !canChange(u) ? (
                  <td className="px-4 py-3 text-xs text-[var(--portal-muted)]">
                    Supervisor only
                  </td>
                ) : canEdit ? (
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="text-sm font-medium text-[var(--portal-accent)] hover:underline"
                        onClick={() => setDrawer({ entry: u, isNew: false })}
                      >
                        Edit
                      </button>
                      {u.isActive ? (
                        <button
                          type="button"
                          disabled={saving}
                          className="text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
                          onClick={() => {
                            if (
                              !window.confirm(
                                `Remove access for ${u.email}? They will no longer be able to sign in.`,
                              )
                            ) {
                              return;
                            }
                            setSaving(true);
                            setPersistError(null);
                            void deactivateAllowlistAction(u.id).then(
                              (result) => {
                                setSaving(false);
                                if (!result.ok) {
                                  setPersistError(result.error);
                                  return;
                                }
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.id === result.entry.id
                                      ? result.entry
                                      : r,
                                  ),
                                );
                                router.refresh();
                              },
                            );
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
                  colSpan={canEdit ? 5 : 4}
                  className="px-4 py-12 text-center text-[var(--portal-muted)]"
                >
                  No allowlisted users yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {drawer ? (
        <AccessDrawer
          entry={drawer.entry}
          isNew={drawer.isNew}
          canEdit={canEdit}
          canManageSupervisors={canManageSupervisors}
          existingEmails={existingEmails}
          onClose={() => setDrawer(null)}
          onSave={(next) => {
            setSaving(true);
            setPersistError(null);
            void saveAllowlistAction(next).then((result) => {
              setSaving(false);
              if (!result.ok) {
                setPersistError(result.error);
                return;
              }
              setRows((prev) => {
                const exists = prev.some((r) => r.id === result.entry.id);
                if (exists) {
                  return prev.map((r) =>
                    r.id === result.entry.id ? result.entry : r,
                  );
                }
                return [...prev, result.entry];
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
