"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireDb } from "@/lib/db";
import {
  processSteps,
  projectStepCompletions,
  projects,
  statusHistory,
} from "@/lib/db/schema";
import { projectToRow } from "@/lib/data/project-row";
import type { ProjectRow } from "@/lib/data/types";
import { getProjectStatusLabel } from "@/lib/process/status";
import { auth } from "@/auth";
import { isAuthConfigured } from "@/lib/env";

const numStr = (v: number | null | undefined): string | null => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return null;
  return String(v);
};

export type ProjectMutationResult =
  | { ok: true; project: ProjectRow }
  | { ok: false; error: string };

export type DeleteMutationResult =
  | { ok: true }
  | { ok: false; error: string };

const requireEditor = async () => {
  // Preview / auth-not-configured: allow editors (matches UI preview role).
  if (!isAuthConfigured()) {
    return { ok: true as const, userId: "preview@local" };
  }

  const session = await auth();
  const role = session?.user?.role;
  if (!session?.user || role !== "secretary") {
    return { ok: false as const, error: "Not authorized to edit projects." };
  }
  return {
    ok: true as const,
    userId: session.user.id ?? session.user.email ?? null,
  };
};

export const saveProjectAction = async (
  input: ProjectRow,
): Promise<ProjectMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;

    const db = requireDb();
    const name = input.name.trim();
    if (!name) return { ok: false, error: "Program / Project name is required." };
    if (!input.publicId.trim()) {
      return { ok: false, error: "Project ID is required." };
    }

    // Unique publicId among other rows
    const clash = await db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(eq(projects.publicId, input.publicId), ne(projects.id, input.id)),
      )
      .limit(1);
    if (clash[0]) {
      return {
        ok: false,
        error: `Project ID ${input.publicId} is already in use.`,
      };
    }

    const existing = await db
      .select()
      .from(projects)
      .where(eq(projects.id, input.id))
      .limit(1);

    const values = {
      publicId: input.publicId.trim(),
      itemNo: numStr(typeof input.itemNo === "number" ? input.itemNo : Number(input.itemNo)),
      ldfYear: input.ldfYear,
      section: input.section,
      name,
      location: input.location,
      approvedBudget: numStr(input.approvedBudget),
      poweAmount: numStr(input.poweAmount),
      accountCode: input.accountCode,
      legacyProjectCode: input.legacyProjectCode,
      powePreparerId: input.powePreparerId,
      plansPreparerId: input.plansPreparerId,
      holdReason: input.holdReason,
      remarks: input.remarks,
      updatedAt: new Date(),
    };

    if (existing[0]) {
      await db
        .update(projects)
        .set(values)
        .where(eq(projects.id, input.id));
      await db
        .insert(statusHistory)
        .values({
          projectId: input.id,
          eventType: "field_edit",
          fromValue: existing[0].name,
          toValue: name,
          note: `Saved ${input.publicId}`,
          actorUserId: gate.userId,
        });
    } else {
      await db.insert(projects).values({
        id: input.id,
        ...values,
        createdAt: input.createdAt ? new Date(input.createdAt) : new Date(),
      });
      await db.insert(statusHistory).values({
        projectId: input.id,
        eventType: "import",
        toValue: input.publicId,
        note: "Created from tracking",
        actorUserId: gate.userId,
      });
    }

    // Replace completions to match checklist
    const steps = await db.select().from(processSteps);
    const codeToId = new Map(steps.map((s) => [s.code, s.id]));
    await db
      .delete(projectStepCompletions)
      .where(eq(projectStepCompletions.projectId, input.id));

    const completionRows = input.completions
      .map((c) => {
        const stepId = codeToId.get(c.stepCode);
        if (!stepId) return null;
        return {
          projectId: input.id,
          stepId,
          completedAt: new Date(c.completedAt),
          completedByUserId: gate.userId,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    if (completionRows.length) {
      await db.insert(projectStepCompletions).values(completionRows);
    }

    const saved: ProjectRow = projectToRow({
      ...input,
      name,
      excelStatus: getProjectStatusLabel(input),
      completions: input.completions,
    });

    revalidatePath("/dashboard");
    revalidatePath("/tracking");
    revalidatePath("/personnel");

    return { ok: true, project: saved };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed.";
    return { ok: false, error: message };
  }
};

export const deleteProjectAction = async (
  projectId: string,
): Promise<DeleteMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;

    const db = requireDb();
    await db.delete(projects).where(eq(projects.id, projectId));

    revalidatePath("/dashboard");
    revalidatePath("/tracking");
    revalidatePath("/personnel");
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed.";
    return { ok: false, error: message };
  }
};
