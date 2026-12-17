export type AppRole = "supervisor" | "secretary" | "division_head";

export const APP_ROLES: AppRole[] = ["supervisor", "secretary", "division_head"];

export const isAppRole = (value: unknown): value is AppRole =>
  typeof value === "string" && (APP_ROLES as string[]).includes(value);

export type Feature =
  | "edit_projects"
  | "manage_personnel"
  | "manage_access"
  | "endorse_bac"
  | "edit_procurement"
  | "assign_personnel"
  | "classify_personnel"
  | "manage_supervisors"
  | "notifications"
  | "unassigned_counter";

/** Supervisor is not listed: it passes every feature, including ones added later. */
const FEATURES_BY_ROLE: Record<Exclude<AppRole, "supervisor">, Feature[]> = {
  secretary: [
    "edit_projects",
    "manage_personnel",
    "manage_access",
    "endorse_bac",
    "edit_procurement",
  ],
  division_head: [],
};

export const canUse = (
  role: AppRole | null | undefined,
  feature: Feature,
): boolean => {
  if (!role) return false;
  if (role === "supervisor") return true;
  return FEATURES_BY_ROLE[role].includes(feature);
};

export const ROLE_LABELS: Record<AppRole, string> = {
  supervisor: "Supervisor",
  secretary: "Editor",
  division_head: "Viewer",
};
