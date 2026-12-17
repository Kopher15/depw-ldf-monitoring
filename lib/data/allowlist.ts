import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { allowlist } from "@/lib/db/schema";
import type { AppRole } from "@/lib/auth/access";
import { getBootstrapSupervisorEmails } from "@/lib/auth/bootstrap";
import { isDatabaseConfigured } from "@/lib/env";

export type AllowlistLookup = {
  id: string;
  email: string;
  role: AppRole;
  displayName: string | null;
  isActive: boolean;
};

const toLookup = (row: typeof allowlist.$inferSelect): AllowlistLookup => ({
  id: row.id,
  email: row.email,
  role: row.role,
  displayName: row.displayName,
  isActive: row.isActive,
});

/** DB-backed allowlist lookup for Auth.js callbacks (Edge-safe when DB unset). */
export const findActiveAllowlistByEmail = async (
  email: string,
): Promise<AllowlistLookup | null> => {
  if (!isDatabaseConfigured()) return null;
  const db = getDb();
  if (!db) return null;

  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const rows = await db
    .select()
    .from(allowlist)
    .where(eq(allowlist.email, normalized))
    .limit(1);
  const row = rows[0];
  if (!row || !row.isActive) return null;
  return toLookup(row);
};

/** Ensure a bootstrap email exists, is active, and holds the bootstrap role. */
export const ensureAllowlistRole = async (
  email: string,
  role: AppRole,
): Promise<AllowlistLookup | null> => {
  if (!isDatabaseConfigured()) return null;
  const db = getDb();
  if (!db) return null;

  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const existing = await db
    .select()
    .from(allowlist)
    .where(eq(allowlist.email, normalized))
    .limit(1);
  const row = existing[0];

  if (row) {
    const [updated] = await db
      .update(allowlist)
      .set({ role, isActive: true, updatedAt: new Date() })
      .where(eq(allowlist.id, row.id))
      .returning();
    return toLookup(updated ?? row);
  }

  const [created] = await db
    .insert(allowlist)
    .values({ email: normalized, role, isActive: true })
    .returning();
  return created ? toLookup(created) : null;
};

export const syncAllowlistDisplayName = async (
  email: string,
  displayName: string | null | undefined,
): Promise<void> => {
  if (!isDatabaseConfigured()) return;
  const db = getDb();
  if (!db) return;
  const normalized = email.trim().toLowerCase();
  const name = displayName?.trim() || null;
  if (!normalized || !name) return;
  await db
    .update(allowlist)
    .set({ displayName: name, updatedAt: new Date() })
    .where(eq(allowlist.email, normalized));
};

/** Active supervisor emails from the allowlist plus env bootstrap list. */
export const getActiveSupervisorEmails = async (): Promise<string[]> => {
  const emails = new Set(getBootstrapSupervisorEmails());
  const db = getDb();
  if (db) {
    const rows = await db
      .select({ email: allowlist.email })
      .from(allowlist)
      .where(and(eq(allowlist.role, "supervisor"), eq(allowlist.isActive, true)));
    for (const r of rows) emails.add(r.email.trim().toLowerCase());
  }
  return [...emails];
};
