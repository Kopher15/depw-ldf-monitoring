/** Comma-separated Google emails that start as Editor (secretary). */
export const getBootstrapSecretaryEmails = (): string[] => {
  const raw = process.env.BOOTSTRAP_SECRETARY_EMAILS ?? "";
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
