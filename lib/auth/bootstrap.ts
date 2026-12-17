import type { AppRole } from "@/lib/auth/access";

const parseEmails = (raw: string | undefined): string[] =>
  (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/** Comma-separated Google emails that start as Supervisor. */
export const getBootstrapSupervisorEmails = (): string[] =>
  parseEmails(process.env.BOOTSTRAP_SUPERVISOR_EMAILS);

/** Comma-separated Google emails that start as Editor (secretary). */
export const getBootstrapSecretaryEmails = (): string[] =>
  parseEmails(process.env.BOOTSTRAP_SECRETARY_EMAILS);

/** Comma-separated Google emails that start as Viewer (division head). */
export const getBootstrapViewerEmails = (): string[] =>
  parseEmails(process.env.BOOTSTRAP_VIEWER_EMAILS);

export const getBootstrapRole = (email: string): AppRole | null => {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  if (getBootstrapSupervisorEmails().includes(normalized)) return "supervisor";
  if (getBootstrapSecretaryEmails().includes(normalized)) return "secretary";
  if (getBootstrapViewerEmails().includes(normalized)) return "division_head";
  return null;
};
