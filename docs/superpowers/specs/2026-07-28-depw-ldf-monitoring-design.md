# DEPW Planning Division — LDF Monitoring App Design

**Date:** 2026-07-28  
**Status:** Approved for implementation planning  
**Source data:** `LDF 2024-2026 Monitoring.xlsx`

## 1. Goal

Build an internal government-style webapp for the **Department of Engineering and Public Works (DEPW), Planning Division (Cebu City)** to monitor Local Development Fund (LDF) projects from **CPDO endorsement through ABC approval** (endorsement path toward BAC).

v1 focuses on a **secured, scalable database** and the monitoring UX that depends on it. Bidding and construction are out of scope for v1 but the process model can be extended later.

## 2. Users & access

| Role | Access |
|------|--------|
| **Secretary** | Create/edit projects, advance/revert checklist, set/clear holds, manage personnel, manage email allowlist, remarks |
| **Division Head** | Read-only: dashboard, filters, tracking table, history |

**Authentication**

- Google OAuth via Auth.js only (no password accounts).
- Sign-in allowed only if email is on an **active allowlist**.
- Bootstrap secretary emails via env (e.g. `BOOTSTRAP_SECRETARY_EMAILS`) so the app is never open by default.
- Division Head emails added in-app by a secretary.

**Personnel vs users**

- **App users** = allowlisted Google accounts with a role.
- **Personnel** = POWE/Plans preparer names used for assignment (not login accounts).

## 3. Scope boundaries

**In scope (v1)**

- LDF years 2024–2026 (and future years as data).
- Project sections: **Horizontal** and **Vertical** only.
- Process: sequential checklist from Excel STATUS REF through **ABC Done / endorsed to Gilfer**.
- Dashboard metrics and Excel-like tracking grid.
- Import existing Excel data (HOR/VER only).

**Out of scope (v1)**

- Structural and City Architect projects (excluded from import and UI).
- Post-ABC phases (For Bidding → Construction → Completed).
- Public / citizen access.
- File uploads (plans/PDFs) — deferred.
- Engineer self-service login.

## 4. Architecture

```
Browser (Secretary | Division Head)
    → Next.js App Router (Vercel)
    → Auth.js Google OAuth + allowlist gate
    → Server Actions (Zod + role checks)
    → Drizzle ORM
    → Neon Postgres
```

**Stack (locked):** clone/start from `Kopher15/app-starter` — Next.js App Router, TypeScript, Tailwind, shadcn/ui, Auth.js (Google), Drizzle, Neon, Vercel.

Secrets live in `.env.local` / Vercel env only.

## 5. Data model

### 5.1 Tables

#### `allowlist`

| Column | Notes |
|--------|--------|
| id | UUID PK |
| email | unique, normalized lowercase |
| role | `secretary` \| `division_head` |
| is_active | boolean |
| created_at / updated_at | |

Gate: Auth callback / session enrichment rejects non-allowlisted emails.

#### `users` / `accounts` / `sessions` / `verification_tokens`

Standard Auth.js Drizzle adapter tables. App role resolved from `allowlist` by email (not stored only on JWT without DB check on writes).

#### `personnel`

| Column | Notes |
|--------|--------|
| id | UUID PK |
| display_name | from Excel FULL NAME / SHORTHAND |
| notes | nullable |
| is_active | boolean |
| created_at / updated_at | |

#### `projects`

| Column | Notes |
|--------|--------|
| id | UUID PK (internal) |
| public_id | unique text, user-facing, e.g. `HOR-24-01` |
| item_no | from Excel (decimal allowed, e.g. 0.1) |
| ldf_year | integer (2024, 2025, 2026, …) |
| section | `horizontal` \| `vertical` |
| name | Program / Project |
| location | |
| approved_budget | numeric (PHP) |
| powe_amount | numeric, nullable |
| account_code | text, nullable |
| legacy_project_code | Excel PROJECT CODE (often `(pending)`) |
| powe_preparer_id | FK → personnel, nullable |
| plans_preparer_id | FK → personnel, nullable |
| hold_reason | enum/text nullable — see §5.3 |
| remarks | text |
| created_at / updated_at | |

Indexes: `public_id` unique; `(ldf_year, section)`; preparer FKs; `hold_reason` where not null.

#### `process_steps`

| Column | Notes |
|--------|--------|
| id | UUID PK |
| code | stable slug, e.g. `for_inspection` |
| label | Excel STATUS string |
| description | from STATUS REF |
| sort_order | integer, unique sequence |
| counts_as_pending | boolean (from Excel) |
| is_active | boolean |

Seeded once from STATUS REF for statuses from **For Inspection** through **ABC Done / endorsed to Gilfer** (inclusive). Not steps: holds, C/O, cancelled, post-ABC statuses.

#### `project_step_completions`

| Column | Notes |
|--------|--------|
| id | UUID PK |
| project_id | FK → projects |
| step_id | FK → process_steps |
| completed_at | timestamptz (shown under status in UI) |
| completed_by_user_id | FK → users, nullable for import |
| Unique | `(project_id, step_id)` |

#### `status_history`

| Column | Notes |
|--------|--------|
| id | UUID PK |
| project_id | FK |
| event_type | `step_completed` \| `step_reverted` \| `hold_set` \| `hold_cleared` \| `field_edit` \| `import` |
| from_value / to_value | JSON or text |
| note | optional reason |
| actor_user_id | nullable for import |
| created_at | |

### 5.2 Public project ID

**Format:** `{SECTION}-{YY}-{NN}`

| Section | Prefix |
|---------|--------|
| Horizontal | `HOR` |
| Vertical | `VER` |

- `YY` = last two digits of `ldf_year` (2024 → `24`).
- `NN` = zero-padded sequence within `(section, ldf_year)`, starting at `01`.

Examples: `HOR-24-01`, `VER-25-03`.

**Rules**

- UUID remains internal primary key.
- `public_id` is unique, indexed, displayed in all UI.
- On import: for each `(section, year)`, sort by Excel Item No. then name; assign `01…N`.
- On create: allocate next sequence for that section+year (transaction-safe counter or `MAX+1` with unique constraint retry).
- Excel `PROJECT CODE` stored as `legacy_project_code` only.

### 5.3 Holds & exceptions

Not checklist columns. Stored on `projects.hold_reason`:

- `pending_cpdo_endorsement`
- `private_property_issue`
- `pending_consent_deed`
- `realigned_cancelled`
- `co_city_architect` (should be rare after HOR/VER filter; retained for data safety)
- `co_other_office`
- `other`

While hold is set, **no step may be advanced**. Clearing hold resumes at the next unfinished step.

### 5.4 Sequential checklist rules

1. Steps ordered by `process_steps.sort_order`.
2. Secretary may complete only the **next** unfinished step, or **revert** the latest completed step (with reason → history).
3. Completing a step inserts `project_step_completions` with `completed_at` (defaults to now; secretary may set/edit the date when completing).
4. Current progress = highest completed step; UI marks the next step as Current.
5. “Fully endorsed toward BAC” = all process steps through ABC Done completed AND `hold_reason` is null.

## 6. Metrics & dashboard

### 6.1 Personnel performance

For each active personnel:

- **Assigned** = distinct projects where they are POWE preparer and/or Plans preparer.
- **Completed** = assigned projects that have completed the step **Plans & POWE Done**.
- **Time to finish** = days from project `created_at` to `completed_at` of Plans & POWE Done; show average and median.

### 6.2 BAC / ABC completions by LDF year

Count of projects with full checklist through **ABC Done / endorsed to Gilfer** and no active hold, grouped by `ldf_year`.

### 6.3 Tracking row metrics

- **% complete** = completed steps ÷ total active process steps.
- Checklist cells show status label with **small date under the label** (`completed_at`), not a day-count on the grid.
- Duration analytics remain on the **dashboard** (personnel cards), not as day counters in checklist columns.

## 7. Tracking UI

### 7.1 Layout

Excel-like data grid:

**Frozen left columns:** Item No. + Program/Project (project name).

**Scrollable:** Location → Approved Budget → POWE Amount → Account Code → Project Code (legacy) → POWE Preparer → Plans Preparer → checklist step columns → Remarks.

Column order of project details matches the Excel data sheets.

Excel STATUS / STATUS DATE / STATUS LOG are replaced by checklist + `status_history` (history via row detail / panel).

### 7.2 Checklist cell

- Column header = process step label.
- Cell: short status (`Done` / `Current` / empty) with **small date beneath** when completed.

### 7.3 Excel-like behavior

- Per-column **filter** (text, multi-select for section/preparer/hold, LDF year).
- **Sort** by detail columns and % complete.
- **Resize** columns.
- **Show/hide** optional detail columns (session-level acceptable for v1).
- Sticky header with filter controls.
- Secretary: inline or drawer edits; Division Head: same grid, read-only.

### 7.4 Pages (v1)

1. Sign-in (Google).
2. Dashboard (metrics).
3. Tracking (per LDF year or unified with year filter).
4. Personnel registry (secretary).
5. Allowlist / access (secretary).
6. Project detail / history.

Visual language: clean, modern, low contrast, professional government portal — not flashy consumer UI.

## 8. Excel import

**File:** `LDF 2024-2026 Monitoring.xlsx`

| Sheet | Target |
|-------|--------|
| PERSONNEL | `personnel` |
| STATUS REF | `process_steps` (For Inspection → ABC Done only) |
| 2024/2025/2026 DATA | `projects` where Section is Horizontal or Vertical |
| STATUS LOG | `status_history` (matching projects) |
| DASHBOARD | ignored (computed live) |

**Backfill completions**

- Map Excel STATUS to nearest process step or hold.
- If STATUS is a process step: mark all steps with `sort_order` ≤ that step as completed; use STATUS DATE when present.
- If STATUS is a hold/exception: set `hold_reason`; complete prior steps only when STATUS LOG clearly implies them (best-effort); secretary corrects after import.
- Assign `public_id` per §5.2.
- Skip Structural and City Architect rows.

**Allowlist** is not in Excel — env bootstrap only.

## 9. Security controls

- Google OAuth + active allowlist required for any session.
- Every mutating Server Action: authenticate → resolve role → authorize → Zod-validate → write → audit.
- Division Head cannot call write actions (UI hidden and server-enforced).
- No secrets in repo; Neon SSL; least-privilege DB role for the app.
- Soft-delete or deactivate for allowlist/personnel preferred over hard delete when referenced.

## 10. Extensibility

- New LDF years: data only (no schema change).
- New process steps: insert into `process_steps` with sort_order (UI columns follow).
- Post-ABC phases: add steps or a second process phase later without changing project identity.
- Structural/CAO: add section enum values + prefixes if scope expands.

## 11. Implementation phases (preview)

1. Scaffold from app-starter; Neon schema + Auth.js allowlist.
2. Seed process steps, personnel, import HOR/VER projects + completions.
3. Tracking grid (freeze, filter, checklist + timestamps).
4. Secretary mutations + history.
5. Dashboard metrics.
6. Polish + phone/desktop smoke for internal use.

Detailed task plan follows in a separate implementation plan after this spec is confirmed.

## 12. Decisions log

| Topic | Decision |
|-------|----------|
| Monitoring end | Through ABC Done only |
| Roles | Secretary + Division Head |
| Progress model | Sequential checklist |
| Step granularity | Full Excel statuses through ABC |
| Auth gate | Email allowlist |
| Excel data | Full import (scoped sections) |
| DB approach | Normalized process engine |
| Sections | Horizontal + Vertical only |
| Public ID | `HOR\|VER-YY-NN` |
| Freeze columns | Item No. + Project name |
| Checklist date | Small timestamp under status label |
| Personnel “completed” | Reached Plans & POWE Done |
| BAC metric | Full checklist through ABC Done, no hold |
