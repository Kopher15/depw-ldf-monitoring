"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireDb } from "@/lib/db";
import {
  personnel,
  processSteps,
  projectStepCompletions,
  projects,
  statusHistory,
} from "@/lib/db/schema";
import { canUse } from "@/lib/auth/access";
import { requireFeature } from "@/lib/auth/require-feature";
import { projectToRow } from "@/lib/data/project-row";
import type { ProjectRow, SeedCompletion } from "@/lib/data/types";
import { notifySupervisors } from "@/lib/notifications/notify";
import {
  canFillDraftsmanSlot,
  canFillEstimatorSlot,
  isUnassigned,
} from "@/lib/process/assignment";
import {
  completionMapFrom,
  getMaxCompletedOrder,
  getProjectStatusLabel,
} from "@/lib/process/status";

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

const revalidateProjectPages = () => {
  revalidatePath("/dashboard");
  revalidatePath("/tracking");
  revalidatePath("/procurement");
  revalidatePath("/personnel");
};

type HistoryEvent =
  | "step_completed"
  | "step_reverted"
  | "hold_set"
  | "hold_cleared";

const statusEventType = (
  before: { completionByCode: Record<string, string | null>; holdReason: string | null },
  after: { completionByCode: Record<string, string | null>; holdReason: string | null },
): HistoryEvent => {
  if (after.holdReason && !before.holdReason) return "hold_set";
  if (!after.holdReason && before.holdReason) return "hold_cleared";
  if (after.holdReason) return "hold_set";
  return getMaxCompletedOrder(after.completionByCode) >=
    getMaxCompletedOrder(before.completionByCode)
    ? "step_completed"
    : "step_reverted";
};

const validateAssignment = async (
  db: ReturnType<typeof requireDb>,
  slots: { estimatorId: string | null; draftsmanId: string | null },
): Promise<string | null> => {
  const ids = [slots.estimatorId, slots.draftsmanId].filter(
    (id): id is string => Boolean(id),
  );
  if (ids.length === 0) return null;
  const people = await db
    .select({
      id: personnel.id,
      displayName: personnel.displayName,
      category: personnel.category,
      isActive: personnel.isActive,
    })
    .from(personnel)
    .where(inArray(personnel.id, ids));
  const byId = new Map(people.map((p) => [p.id, p]));

  if (slots.estimatorId) {
    const person = byId.get(slots.estimatorId);
    if (!person || !person.isActive) return "The selected estimator is not active.";
    if (!canFillEstimatorSlot(person.category)) {
      return `${person.displayName} is not classified as an Estimator. A draftsman can never be the estimator.`;
    }
  }
  if (slots.draftsmanId) {
    const person = byId.get(slots.draftsmanId);
    if (!person || !person.isActive) return "The selected draftsman is not active.";
    if (!canFillDraftsmanSlot(person.category)) {
      return `${person.displayName} has no personnel category yet. Classify them in Personnel first.`;
    }
  }
  return null;
};

export const saveProjectAction = async (
  input: ProjectRow,
): Promise<ProjectMutationResult> => {
  try {
    const gate = await requireFeature("edit_projects", "Not authorized to edit projects.");
    if (!gate.ok) return gate;

    const db = requireDb();
    const name = input.name.trim();
    if (!name) return { ok: false, error: "Program / Project name is required." };
    if (!input.publicId.trim()) {
      return { ok: false, error: "Project ID is required." };
    }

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

    const [existing] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, input.id))
      .limit(1);

    const steps = await db.select().from(processSteps);
    const codeToId = new Map(steps.map((s) => [s.code, s.id]));
    const idToCode = new Map(steps.map((s) => [s.id, s.code]));

    const storedCompletions: SeedCompletion[] = existing
      ? (
          await db
            .select()
            .from(projectStepCompletions)
            .where(eq(projectStepCompletions.projectId, input.id))
        )
          .map((c) => ({
            stepCode: idToCode.get(c.stepId) ?? "",
            completedAt: c.completedAt.toISOString(),
          }))
          .filter((c) => c.stepCode)
      : [];

    const estimatorId = input.powePreparerId || null;
    const draftsmanId = input.plansPreparerId || null;
    const estimatorChanged = estimatorId !== (existing?.powePreparerId ?? null);
    const draftsmanChanged = draftsmanId !== (existing?.plansPreparerId ?? null);
    const assignmentChanged = estimatorChanged || draftsmanChanged;

    if (assignmentChanged && !canUse(gate.role, "assign_personnel")) {
      return {
        ok: false,
        error: "Only a supervisor can assign the estimator and draftsman.",
      };
    }
    if (assignmentChanged) {
      const problem = await validateAssignment(db, {
        estimatorId: estimatorChanged ? estimatorId : null,
        draftsmanId: draftsmanChanged ? draftsmanId : null,
      });
      if (problem) return { ok: false, error: problem };
    }

    // Planning is frozen after Endorse to BAC; holds are managed from Procurement.
    const isEndorsed = Boolean(existing?.endorsedToBacAt);
    const holdReason = isEndorsed ? (existing?.holdReason ?? null) : input.holdReason;
    const completions = isEndorsed ? storedCompletions : input.completions;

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
      powePreparerId: estimatorId,
      plansPreparerId: draftsmanId,
      holdReason,
      remarks: input.remarks,
      updatedAt: new Date(),
    };

    if (existing) {
      await db.update(projects).set(values).where(eq(projects.id, input.id));
      await db.insert(statusHistory).values({
        projectId: input.id,
        eventType: "field_edit",
        fromValue: existing.name,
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

    if (!isEndorsed) {
      await db
        .delete(projectStepCompletions)
        .where(eq(projectStepCompletions.projectId, input.id));
      const completionRows = completions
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
    }

    const before = {
      completionByCode: completionMapFrom(storedCompletions),
      holdReason: existing?.holdReason ?? null,
    };
    const after = { completionByCode: completionMapFrom(completions), holdReason };
    const beforeLabel = getProjectStatusLabel(before);
    const afterLabel = getProjectStatusLabel(after);
    const statusChanged = Boolean(existing) && beforeLabel !== afterLabel;

    if (statusChanged) {
      await db.insert(statusHistory).values({
        projectId: input.id,
        eventType: statusEventType(before, after),
        fromValue: beforeLabel,
        toValue: afterLabel,
        actorUserId: gate.userId,
      });
    }
    if (assignmentChanged) {
      await db.insert(statusHistory).values({
        projectId: input.id,
        eventType: "assignment",
        fromValue: `${existing?.powePreparerId ?? "—"} / ${existing?.plansPreparerId ?? "—"}`,
        toValue: `${estimatorId ?? "—"} / ${draftsmanId ?? "—"}`,
        note: "Estimator / Draftsman",
        actorUserId: gate.userId,
      });
    }

    const saved: ProjectRow = projectToRow({
      ...input,
      name,
      powePreparerId: estimatorId,
      plansPreparerId: draftsmanId,
      holdReason,
      excelStatus: afterLabel,
      completions,
      endorsedToBacAt: existing?.endorsedToBacAt?.toISOString() ?? null,
    });

    if (!existing || statusChanged) {
      try {
        await notifySupervisors({
          projectId: saved.id,
          publicId: saved.publicId,
          projectName: saved.name,
          event: existing ? "status_changed" : "created",
          detail: existing
            ? `Planning status changed from ${beforeLabel} to ${afterLabel}.`
            : `Project added with status ${afterLabel}.`,
          needsAssignment: isUnassigned(saved),
          phase: "planning",
          actorEmail: gate.email,
        });
      } catch (err) {
        console.error("Supervisor notification failed", err);
      }
    }

    revalidateProjectPages();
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
    const gate = await requireFeature("edit_projects", "Not authorized to edit projects.");
    if (!gate.ok) return gate;

    const db = requireDb();
    await db.delete(projects).where(eq(projects.id, projectId));

    revalidateProjectPages();
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed.";
    return { ok: false, error: message };
  }
};
