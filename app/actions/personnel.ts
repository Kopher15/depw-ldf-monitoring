"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canUse } from "@/lib/auth/access";
import { requireFeature } from "@/lib/auth/require-feature";
import { requireDb } from "@/lib/db";
import { personnel, projects } from "@/lib/db/schema";
import { toSeedPersonnel } from "@/lib/data/db-load";
import type { SeedPersonnel } from "@/lib/data/types";

export type PersonnelMutationResult =
  | { ok: true; person: SeedPersonnel }
  | { ok: false; error: string };

const requireEditor = () =>
  requireFeature("manage_personnel", "Not authorized to edit personnel.");

const personInput = z.object({
  id: z.uuid(),
  displayName: z.string().trim().min(1, "Display name is required.").max(200),
  category: z.enum(["estimator", "draftsman"]).nullable(),
  notes: z.string().max(2000).nullable(),
  isActive: z.boolean(),
});

const revalidatePersonnelPages = () => {
  revalidatePath("/personnel");
  revalidatePath("/tracking");
  revalidatePath("/dashboard");
};

export const savePersonnelAction = async (
  input: SeedPersonnel,
): Promise<PersonnelMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;

    const parsed = personInput.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid personnel details.",
      };
    }
    const data = parsed.data;

    const db = requireDb();
    const [existing] = await db
      .select()
      .from(personnel)
      .where(eq(personnel.id, data.id))
      .limit(1);

    const categoryChanged = data.category !== (existing?.category ?? null);
    if (categoryChanged && !canUse(gate.role, "classify_personnel")) {
      return {
        ok: false,
        error: "Only a supervisor can set Estimator or Draftsman.",
      };
    }

    if (existing && categoryChanged && data.category !== "estimator") {
      const asEstimator = await db
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(eq(projects.powePreparerId, data.id), isNull(projects.endorsedToBacAt)),
        );
      if (asEstimator.length > 0) {
        return {
          ok: false,
          error: `${data.displayName} is the estimator on ${asEstimator.length} planning project(s). Reassign those first; a draftsman can never be an estimator.`,
        };
      }
    }

    const values = {
      displayName: data.displayName,
      category: data.category,
      notes: data.notes?.trim() || null,
      isActive: data.isActive,
      updatedAt: new Date(),
    };

    const [row] = existing
      ? await db
          .update(personnel)
          .set(values)
          .where(eq(personnel.id, data.id))
          .returning()
      : await db
          .insert(personnel)
          .values({ id: data.id, ...values })
          .returning();

    if (!row) return { ok: false, error: "Failed to save personnel." };
    revalidatePersonnelPages();
    return { ok: true, person: toSeedPersonnel(row) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Save failed.",
    };
  }
};

export const deactivatePersonnelAction = async (
  id: string,
): Promise<PersonnelMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;
    const db = requireDb();
    const [updated] = await db
      .update(personnel)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(personnel.id, id))
      .returning();
    if (!updated) return { ok: false, error: "Personnel not found." };
    revalidatePersonnelPages();
    return { ok: true, person: toSeedPersonnel(updated) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Deactivate failed.",
    };
  }
};
