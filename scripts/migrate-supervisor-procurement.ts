/**
 * Additive migration for the supervisor role, personnel categories, procurement
 * and notifications. The Neon database is shared with other apps, so drizzle-kit
 * push (which would drop their tables) must not be used. Safe to re-run.
 * Usage: npm run db:migrate-supervisor
 */
import { neon } from "@neondatabase/serverless";

const STATEMENTS = [
  `ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'supervisor'`,
  `ALTER TYPE history_event ADD VALUE IF NOT EXISTS 'assignment'`,
  `ALTER TYPE history_event ADD VALUE IF NOT EXISTS 'endorsed_bac'`,
  `ALTER TYPE history_event ADD VALUE IF NOT EXISTS 'procurement_step'`,
  `DO $$ BEGIN
     CREATE TYPE personnel_category AS ENUM ('estimator', 'draftsman');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
     CREATE TYPE notification_event AS ENUM ('created', 'status_changed');
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `ALTER TABLE personnel ADD COLUMN IF NOT EXISTS category personnel_category`,
  `ALTER TABLE projects
     ADD COLUMN IF NOT EXISTS endorsed_to_bac_at timestamptz,
     ADD COLUMN IF NOT EXISTS pre_procurement_skipped boolean NOT NULL DEFAULT false,
     ADD COLUMN IF NOT EXISTS pre_bid_exceptional boolean NOT NULL DEFAULT false,
     ADD COLUMN IF NOT EXISTS post_qual_exceptional boolean NOT NULL DEFAULT false,
     ADD COLUMN IF NOT EXISTS requires_higher_approval boolean NOT NULL DEFAULT false`,
  `CREATE TABLE IF NOT EXISTS procurement_completions (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     step_code text NOT NULL,
     completed_at timestamptz NOT NULL,
     completed_by_user_id text
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS procurement_project_step_uidx
     ON procurement_completions (project_id, step_code)`,
  `CREATE TABLE IF NOT EXISTS notifications (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     recipient_email text NOT NULL,
     project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     event_type notification_event NOT NULL,
     title text NOT NULL,
     body text NOT NULL,
     needs_assignment boolean NOT NULL DEFAULT false,
     read_at timestamptz,
     email_sent_at timestamptz,
     email_error text,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS notifications_recipient_idx
     ON notifications (recipient_email, created_at)`,
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = neon(url);
  for (const statement of STATEMENTS) {
    console.log(statement.split("\n")[0].trim());
    await sql.query(statement);
  }
  console.log("Supervisor / procurement schema ready.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
