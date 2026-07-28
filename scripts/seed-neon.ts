/**
 * Import data/seed.json into Neon (process steps, personnel, projects, completions).
 * Usage: npx tsx --env-file=.env.local scripts/seed-neon.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import {
  allowlist,
  personnel,
  processSteps,
  projectStepCompletions,
  projects,
  statusHistory,
} from "../lib/db/schema";

type Seed = {
  processSteps: Array<{
    id: string;
    code: string;
    label: string;
    description: string;
    sortOrder: number;
    countsAsPending: boolean;
    isActive: boolean;
  }>;
  personnel: Array<{
    id: string;
    displayName: string;
    notes: string | null;
    isActive: boolean;
  }>;
  projects: Array<{
    id: string;
    publicId: string;
    itemNo: number | string | null;
    ldfYear: number;
    section: "horizontal" | "vertical" | "other";
    name: string;
    location: string | null;
    approvedBudget: number | null;
    poweAmount: number | null;
    accountCode: string | null;
    legacyProjectCode: string | null;
    powePreparerId: string | null;
    plansPreparerId: string | null;
    holdReason:
      | "pending_cpdo_endorsement"
      | "private_property_issue"
      | "pending_consent_deed"
      | "realigned_cancelled"
      | "co_city_architect"
      | "co_other_office"
      | "other"
      | null;
    remarks: string | null;
    createdAt: string;
    completions: Array<{ stepCode: string; completedAt: string }>;
  }>;
  allowlist?: Array<{
    id: string;
    email: string;
    role: "secretary" | "division_head";
    displayName: string | null;
    isActive: boolean;
  }>;
};

const numStr = (v: number | string | null | undefined) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : null;
};

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }

  const seedPath = path.join(process.cwd(), "data", "seed.json");
  const seed = JSON.parse(readFileSync(seedPath, "utf8")) as Seed;
  const sql = neon(url);
  const db = drizzle(sql);

  console.log("Clearing project-related tables…");
  await db.delete(statusHistory);
  await db.delete(projectStepCompletions);
  await db.delete(projects);
  await db.delete(processSteps);
  await db.delete(personnel);
  // keep allowlist (auth) — only seed if empty later

  console.log(`Inserting ${seed.processSteps.length} process steps…`);
  if (seed.processSteps.length) {
    await db.insert(processSteps).values(
      seed.processSteps.map((s) => ({
        id: s.id,
        code: s.code,
        label: s.label,
        description: s.description,
        sortOrder: s.sortOrder,
        countsAsPending: s.countsAsPending,
        isActive: s.isActive,
      })),
    );
  }

  console.log(`Inserting ${seed.personnel.length} personnel…`);
  if (seed.personnel.length) {
    await db.insert(personnel).values(
      seed.personnel.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        notes: p.notes,
        isActive: p.isActive,
      })),
    );
  }

  const stepIdByCode = new Map(seed.processSteps.map((s) => [s.code, s.id]));

  console.log(`Inserting ${seed.projects.length} projects…`);
  const batchSize = 50;
  for (let i = 0; i < seed.projects.length; i += batchSize) {
    const batch = seed.projects.slice(i, i + batchSize);
    await db.insert(projects).values(
      batch.map((p) => ({
        id: p.id,
        publicId: p.publicId,
        itemNo: numStr(p.itemNo),
        ldfYear: p.ldfYear,
        section: p.section,
        name: p.name,
        location: p.location,
        approvedBudget: numStr(p.approvedBudget),
        poweAmount: numStr(p.poweAmount),
        accountCode: p.accountCode,
        legacyProjectCode: p.legacyProjectCode,
        powePreparerId: p.powePreparerId,
        plansPreparerId: p.plansPreparerId,
        holdReason: p.holdReason,
        remarks: p.remarks,
        createdAt: new Date(p.createdAt),
        updatedAt: new Date(),
      })),
    );
  }

  const completionRows: Array<{
    projectId: string;
    stepId: string;
    completedAt: Date;
  }> = [];
  for (const p of seed.projects) {
    for (const c of p.completions) {
      const stepId = stepIdByCode.get(c.stepCode);
      if (!stepId) continue;
      completionRows.push({
        projectId: p.id,
        stepId,
        completedAt: new Date(c.completedAt),
      });
    }
  }
  console.log(`Inserting ${completionRows.length} step completions…`);
  for (let i = 0; i < completionRows.length; i += 200) {
    await db
      .insert(projectStepCompletions)
      .values(completionRows.slice(i, i + 200));
  }

  if (seed.allowlist?.length) {
    console.log(
      `Upserting ${seed.allowlist.length} allowlist rows (skip conflicts)…`,
    );
    for (const a of seed.allowlist) {
      try {
        await db.insert(allowlist).values({
          id: a.id,
          email: a.email.trim().toLowerCase(),
          role: a.role,
          displayName: a.displayName,
          isActive: a.isActive,
        });
      } catch {
        // already exists
      }
    }
  }

  console.log("Neon seed complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
