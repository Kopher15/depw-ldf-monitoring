/** Comma-separated Google emails that start as Editor (secretary). */
export const getBootstrapSecretaryEmails = (): string[] => {
  const raw = process.env.BOOTSTRAP_SECRETARY_EMAILS ?? "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
};

/** Comma-separated Google emails that start as Viewer (division head). */
export const getBootstrapViewerEmails = (): string[] => {
  const raw = process.env.BOOTSTRAP_VIEWER_EMAILS ?? "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
};

export const isBootstrapSecretaryEmail = (email: string): boolean => {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getBootstrapSecretaryEmails().includes(normalized);
};

export const isBootstrapViewerEmail = (email: string): boolean => {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getBootstrapViewerEmails().includes(normalized);
};

export const getBootstrapRole = (
  email: string,
): "secretary" | "division_head" | null => {
  if (isBootstrapSecretaryEmail(email)) return "secretary";
  if (isBootstrapViewerEmail(email)) return "division_head";
  return null;
};
