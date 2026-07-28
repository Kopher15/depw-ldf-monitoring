/**
 * Create app tables/enums on Neon (non-interactive), then import seed.json.
 * Usage: npx tsx --env-file=.env.local scripts/bootstrap-neon.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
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

const DDL = `
DO $$ BEGIN
  CREATE TYPE app_role AS ENUM ('secretary', 'division_head');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE project_section AS ENUM ('horizontal', 'vertical', 'other');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE hold_reason AS ENUM (
    'pending_cpdo_endorsement',
    'private_property_issue',
    'pending_consent_deed',
    'realigned_cancelled',
    'co_city_architect',
    'co_other_office',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE history_event AS ENUM (
    'step_completed',
    'step_reverted',
    'hold_set',
    'hold_cleared',
    'field_edit',
    'import'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Ensure 'other' exists on project_section for older DBs
DO $$ BEGIN
  ALTER TYPE project_section ADD VALUE IF NOT EXISTS 'other';
EXCEPTION WHEN others THEN null; END $$;

CREATE TABLE IF NOT EXISTS allowlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  role app_role NOT NULL,
  display_name text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS allowlist_email_uidx ON allowlist (email);

CREATE TABLE IF NOT EXISTS personnel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS process_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  label text NOT NULL,
  description text NOT NULL,
  sort_order integer NOT NULL,
  counts_as_pending boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS process_steps_code_uidx ON process_steps (code);
CREATE UNIQUE INDEX IF NOT EXISTS process_steps_sort_uidx ON process_steps (sort_order);

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id text NOT NULL,
  item_no numeric(10, 2),
  ldf_year integer NOT NULL,
  section project_section NOT NULL,
  name text NOT NULL,
  location text,
  approved_budget numeric(18, 2),
  powe_amount numeric(18, 2),
  account_code text,
  legacy_project_code text,
  powe_preparer_id uuid REFERENCES personnel(id),
  plans_preparer_id uuid REFERENCES personnel(id),
  hold_reason hold_reason,
  remarks text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS projects_public_id_uidx ON projects (public_id);

CREATE TABLE IF NOT EXISTS project_step_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  step_id uuid NOT NULL REFERENCES process_steps(id),
  completed_at timestamptz NOT NULL,
  completed_by_user_id text
);
CREATE UNIQUE INDEX IF NOT EXISTS project_step_uidx ON project_step_completions (project_id, step_id);

CREATE TABLE IF NOT EXISTS status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  event_type history_event NOT NULL,
  from_value text,
  to_value text,
  note text,
  actor_user_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  // Prefer URL without channel_binding if driver complains — keep as provided.
  const client = neon(url);
  const db = drizzle(client);

  console.log("Creating schema…");
  // Neon HTTP driver accepts one statement per call.
  const statements = [
    `DO $$ BEGIN CREATE TYPE app_role AS ENUM ('secretary', 'division_head'); EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN CREATE TYPE project_section AS ENUM ('horizontal', 'vertical', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN CREATE TYPE hold_reason AS ENUM ('pending_cpdo_endorsement','private_property_issue','pending_consent_deed','realigned_cancelled','co_city_architect','co_other_office','other'); EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN CREATE TYPE history_event AS ENUM ('step_completed','step_reverted','hold_set','hold_cleared','field_edit','import'); EXCEPTION WHEN duplicate_object THEN null; END $$`,
    `DO $$ BEGIN ALTER TYPE project_section ADD VALUE IF NOT EXISTS 'other'; EXCEPTION WHEN others THEN null; END $$`,
    `CREATE TABLE IF NOT EXISTS allowlist (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, role app_role NOT NULL, display_name text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
    `CREATE UNIQUE INDEX IF NOT EXISTS allowlist_email_uidx ON allowlist (email)`,
    `CREATE TABLE IF NOT EXISTS personnel (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), display_name text NOT NULL, notes text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS process_steps (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL, label text NOT NULL, description text NOT NULL, sort_order integer NOT NULL, counts_as_pending boolean NOT NULL DEFAULT false, is_active boolean NOT NULL DEFAULT true)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS process_steps_code_uidx ON process_steps (code)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS process_steps_sort_uidx ON process_steps (sort_order)`,
    `CREATE TABLE IF NOT EXISTS projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), public_id text NOT NULL, item_no numeric(10, 2), ldf_year integer NOT NULL, section project_section NOT NULL, name text NOT NULL, location text, approved_budget numeric(18, 2), powe_amount numeric(18, 2), account_code text, legacy_project_code text, powe_preparer_id uuid REFERENCES personnel(id), plans_preparer_id uuid REFERENCES personnel(id), hold_reason hold_reason, remarks text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
    `CREATE UNIQUE INDEX IF NOT EXISTS projects_public_id_uidx ON projects (public_id)`,
    `CREATE TABLE IF NOT EXISTS project_step_completions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE, step_id uuid NOT NULL REFERENCES process_steps(id), completed_at timestamptz NOT NULL, completed_by_user_id text)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS project_step_uidx ON project_step_completions (project_id, step_id)`,
    `CREATE TABLE IF NOT EXISTS status_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE, event_type history_event NOT NULL, from_value text, to_value text, note text, actor_user_id text, created_at timestamptz NOT NULL DEFAULT now())`,
  ];
  for (const stmt of statements) {
    await client.query(stmt);
  }

  const seedPath = path.join(process.cwd(), "data", "seed.json");
  const seed = JSON.parse(readFileSync(seedPath, "utf8")) as Seed;

  console.log("Clearing project tables…");
  await db.execute(sql`DELETE FROM status_history`);
  await db.execute(sql`DELETE FROM project_step_completions`);
  await db.execute(sql`DELETE FROM projects`);
  await db.execute(sql`DELETE FROM process_steps`);
  await db.execute(sql`DELETE FROM personnel`);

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
  const batchSize = 40;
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
  console.log(`Inserting ${completionRows.length} completions…`);
  for (let i = 0; i < completionRows.length; i += 150) {
    await db
      .insert(projectStepCompletions)
      .values(completionRows.slice(i, i + 150));
  }

  if (seed.allowlist?.length) {
    console.log(`Upserting ${seed.allowlist.length} allowlist rows…`);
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
        // exists
      }
    }
  }

  const count = await db.execute(sql`SELECT count(*)::int AS n FROM projects`);
  console.log("Bootstrap complete. projects =", (count as unknown as Array<{ n: number }>)[0]?.n ?? count);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
