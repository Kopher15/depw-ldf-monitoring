import {
  boolean,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const appRoleEnum = pgEnum("app_role", ["secretary", "division_head"]);
export const sectionEnum = pgEnum("project_section", [
  "horizontal",
  "vertical",
  "other",
]);
export const holdReasonEnum = pgEnum("hold_reason", [
  "pending_cpdo_endorsement",
  "private_property_issue",
  "pending_consent_deed",
  "realigned_cancelled",
  "co_city_architect",
  "co_other_office",
  "other",
]);
export const historyEventEnum = pgEnum("history_event", [
  "step_completed",
  "step_reverted",
  "hold_set",
  "hold_cleared",
  "field_edit",
  "import",
]);

export const allowlist = pgTable(
  "allowlist",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    role: appRoleEnum("role").notNull(),
    /** Synced from Google display name on sign-in; null until first login. */
    displayName: text("display_name"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("allowlist_email_uidx").on(t.email)],
);

export const personnel = pgTable("personnel", {
  id: uuid("id").defaultRandom().primaryKey(),
  displayName: text("display_name").notNull(),
  notes: text("notes"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const processSteps = pgTable(
  "process_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull(),
    sortOrder: integer("sort_order").notNull(),
    countsAsPending: boolean("counts_as_pending").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [
    uniqueIndex("process_steps_code_uidx").on(t.code),
    uniqueIndex("process_steps_sort_uidx").on(t.sortOrder),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    publicId: text("public_id").notNull(),
    itemNo: numeric("item_no", { precision: 10, scale: 2 }),
    ldfYear: integer("ldf_year").notNull(),
    section: sectionEnum("section").notNull(),
    name: text("name").notNull(),
    location: text("location"),
    approvedBudget: numeric("approved_budget", { precision: 18, scale: 2 }),
    poweAmount: numeric("powe_amount", { precision: 18, scale: 2 }),
    accountCode: text("account_code"),
    legacyProjectCode: text("legacy_project_code"),
    powePreparerId: uuid("powe_preparer_id").references(() => personnel.id),
    plansPreparerId: uuid("plans_preparer_id").references(() => personnel.id),
    holdReason: holdReasonEnum("hold_reason"),
    remarks: text("remarks"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("projects_public_id_uidx").on(t.publicId)],
);

export const projectStepCompletions = pgTable(
  "project_step_completions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    stepId: uuid("step_id")
      .notNull()
      .references(() => processSteps.id),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull(),
    completedByUserId: text("completed_by_user_id"),
  },
  (t) => [
    uniqueIndex("project_step_uidx").on(t.projectId, t.stepId),
  ],
);

export const statusHistory = pgTable("status_history", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  eventType: historyEventEnum("event_type").notNull(),
  fromValue: text("from_value"),
  toValue: text("to_value"),
  note: text("note"),
  actorUserId: text("actor_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Allowlist = typeof allowlist.$inferSelect;
export type Personnel = typeof personnel.$inferSelect;
export type ProcessStep = typeof processSteps.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type ProjectStepCompletion = typeof projectStepCompletions.$inferSelect;
