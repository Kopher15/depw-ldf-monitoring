"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { canUse, isAppRole } from "@/lib/auth/access";
import { requireFeature } from "@/lib/auth/require-feature";
import { requireDb } from "@/lib/db";
import { allowlist } from "@/lib/db/schema";
import type { SeedAllowlist } from "@/lib/data/types";

export type AllowlistMutationResult =
  | { ok: true; entry: SeedAllowlist }
  | { ok: false; error: string };

const requireEditor = () =>
  requireFeature("manage_access", "Not authorized to edit access.");

const SUPERVISOR_ONLY = "Only a supervisor can add, change, or remove a supervisor.";

const toEntry = (row: typeof allowlist.$inferSelect): SeedAllowlist => ({
  id: row.id,
  email: row.email,
  role: row.role,
  displayName: row.displayName,
  isActive: row.isActive,
});

export const saveAllowlistAction = async (
  input: SeedAllowlist,
): Promise<AllowlistMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;

    const db = requireDb();
    const email = input.email.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return { ok: false, error: "A valid email is required." };
    }

    const clash = await db
      .select({ id: allowlist.id })
      .from(allowlist)
      .where(and(eq(allowlist.email, email), ne(allowlist.id, input.id)))
      .limit(1);
    if (clash[0]) {
      return { ok: false, error: `${email} is already on the allowlist.` };
    }

    if (!isAppRole(input.role)) {
      return { ok: false, error: "Choose a valid role." };
    }

    const existing = await db
      .select()
      .from(allowlist)
      .where(eq(allowlist.id, input.id))
      .limit(1);

    const touchesSupervisor =
      input.role === "supervisor" || existing[0]?.role === "supervisor";
    if (touchesSupervisor && !canUse(gate.role, "manage_supervisors")) {
      return { ok: false, error: SUPERVISOR_ONLY };
    }

    const values = {
      email,
      role: input.role,
      displayName: input.displayName,
      isActive: input.isActive,
      updatedAt: new Date(),
    };

    if (existing[0]) {
      const [updated] = await db
        .update(allowlist)
        .set(values)
        .where(eq(allowlist.id, input.id))
        .returning();
      revalidatePath("/access");
      return { ok: true, entry: toEntry(updated ?? existing[0]) };
    }

    const [created] = await db
      .insert(allowlist)
      .values({ id: input.id, ...values })
      .returning();
    if (!created) return { ok: false, error: "Failed to create allowlist entry." };
    revalidatePath("/access");
    return { ok: true, entry: toEntry(created) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Save failed.",
    };
  }
};

export const deactivateAllowlistAction = async (
  id: string,
): Promise<AllowlistMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;
    const db = requireDb();
    const [target] = await db
      .select({ role: allowlist.role })
      .from(allowlist)
      .where(eq(allowlist.id, id))
      .limit(1);
    if (target?.role === "supervisor" && !canUse(gate.role, "manage_supervisors")) {
      return { ok: false, error: SUPERVISOR_ONLY };
    }
    const [updated] = await db
      .update(allowlist)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(allowlist.id, id))
      .returning();
    if (!updated) return { ok: false, error: "User not found." };
    revalidatePath("/access");
    return { ok: true, entry: toEntry(updated) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Remove failed.",
    };
  }
};
