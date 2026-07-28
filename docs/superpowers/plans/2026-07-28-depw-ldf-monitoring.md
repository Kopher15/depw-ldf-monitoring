# DEPW LDF Monitoring — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a secured DEPW Planning LDF monitoring app (Horizontal/Vertical, CPDO→ABC) with Drizzle/Neon schema, Excel seed, Excel-like tracking grid, and metrics dashboard — previewable on localhost.

**Architecture:** Next.js App Router + Auth.js Google allowlist + Drizzle/Neon. Preview mode loads `data/seed.json` when `DATABASE_URL` is unset. Mutations and allowlist enforce roles when auth/DB are configured.

**Tech Stack:** Next.js 16, TypeScript, Tailwind, shadcn/ui, Auth.js, Drizzle, Neon, Zod.

**Spec:** `docs/superpowers/specs/2026-07-28-depw-ldf-monitoring-design.md`

---

## File map

| Path | Responsibility |
|------|----------------|
| `lib/db/schema.ts` | All Postgres tables |
| `lib/process/steps.ts` | Canonical process step definitions + hold map |
| `lib/process/public-id.ts` | `HOR\|VER-YY-NN` generator |
| `scripts/export-seed.py` | Excel → `data/seed.json` |
| `data/seed.json` | Preview / import payload |
| `lib/data/projects.ts` | Load projects (DB or seed) |
| `lib/data/metrics.ts` | Dashboard aggregations |
| `components/app-shell.tsx` | Portal chrome |
| `components/tracking-grid.tsx` | Frozen cols, filter, checklist timestamps |
| `app/(portal)/dashboard/page.tsx` | Metrics |
| `app/(portal)/tracking/page.tsx` | LDF tracking table |
| `auth.ts` + `middleware.ts` | Google + allowlist; preview bypass |

---

### Task 1: Schema + process constants

**Files:**
- Modify: `lib/db/schema.ts`
- Create: `lib/process/steps.ts`, `lib/process/public-id.ts`, `lib/process/holds.ts`

- [ ] Replace starter `profiles` stub with full schema from spec (`allowlist`, Auth.js tables if needed, `personnel`, `projects`, `process_steps`, `project_step_completions`, `status_history`).
- [ ] Encode process steps For Inspection → ABC Done and hold reason codes.
- [ ] Implement `buildPublicId(section, year, seq)` → `HOR-24-01`.
- [ ] Commit: `feat(db): add LDF monitoring schema and process constants`

### Task 2: Excel → seed.json

**Files:**
- Create: `scripts/export-seed.py`, `data/seed.json`

- [ ] Export HOR/VER only; assign public IDs; map status→completions or hold; include personnel + steps.
- [ ] Run: `python scripts/export-seed.py`
- [ ] Commit: `chore(data): seed HOR/VER projects from LDF Excel`

### Task 3: Data access + metrics (seed-backed preview)

**Files:**
- Create: `lib/data/projects.ts`, `lib/data/metrics.ts`, `lib/data/types.ts`

- [ ] `getProjects({ year?, section?, q? })` reads seed when no DB.
- [ ] Metrics: personnel assigned/completed/avg days; ABC-complete counts by year.
- [ ] Commit: `feat(data): seed-backed project loader and metrics`

### Task 4: Portal UI — tracking + dashboard

**Files:**
- Create: `components/app-shell.tsx`, `components/tracking-grid.tsx`
- Create: `app/(portal)/layout.tsx`, `app/(portal)/tracking/page.tsx`
- Modify: `app/(portal)/dashboard/page.tsx` or replace `app/dashboard`
- Modify: `app/page.tsx`, `app/layout.tsx`, `app/globals.css`

- [ ] Government portal chrome (low contrast, professional).
- [ ] Tracking grid: freeze Item No. + Project name; filters; checklist Done + small date; % complete; Excel column order.
- [ ] Dashboard metric cards.
- [ ] Home redirects to tracking in preview.
- [ ] Commit: `feat(ui): tracking grid and metrics dashboard preview`

### Task 5: Auth allowlist hooks (ready, optional for preview)

**Files:**
- Modify: `auth.ts`, `middleware.ts`, `.env.example`

- [ ] Allowlist check when auth configured; protect `/dashboard`, `/tracking` when auth on; allow open preview when auth not configured.
- [ ] Document `BOOTSTRAP_SECRETARY_EMAILS`.
- [ ] Commit: `feat(auth): allowlist gate with preview bypass`

### Task 6: Localhost preview

- [ ] `npm install`
- [ ] `npm run dev` → open `http://localhost:3000/tracking`
- [ ] Verify freeze, filters, timestamps, dashboard numbers against seed

---

## Spec coverage check

| Spec area | Task |
|-----------|------|
| Schema + public IDs | 1–2 |
| Sequential steps / holds | 1–2 |
| Metrics + timestamps UI | 3–4 |
| Excel-like grid + freeze A | 4 |
| Allowlist auth | 5 |
| HOR/VER only import | 2 |

## Execution note

User requested immediate localhost preview → execute Tasks 1–6 inline in this session (seed-backed preview first; Neon push when `DATABASE_URL` is provided).
