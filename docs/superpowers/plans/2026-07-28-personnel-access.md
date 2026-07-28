# Personnel, Access & Project Create — Implementation Plan

> **For agentic workers:** Execute inline in this session (user requested build immediately). Steps use checkbox syntax for tracking.

**Goal:** Editor CRUD for personnel and allowlist, Add Project via shared ProjectDrawer, Gmail allowlist-first sign-in with username synced from Google display name; hybrid preview/DB.

**Architecture:** Client panels mirror TrackingGrid (session state from seed). Shared slide-over drawers. Schema + auth callbacks ready for Neon when configured.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind, Auth.js Google, Drizzle schema, seed JSON preview.

---

### File map

| File | Responsibility |
|------|----------------|
| `lib/db/schema.ts` | Add `allowlist.displayName` |
| `lib/data/types.ts` | `SeedAllowlist` type; extend payload |
| `data/seed.json` | Sample `allowlist` entries |
| `lib/data/projects.ts` | `getAllowlist`, `getAllPersonnel`, blank project helper |
| `lib/data/blank-project.ts` | `createBlankProject` + next public id |
| `components/project-drawer.tsx` | Create mode + personnel selects |
| `components/personnel-panel.tsx` | Personnel table + drawer CRUD |
| `components/personnel-drawer.tsx` | Personnel form slide-over |
| `components/access-panel.tsx` | Allowlist table + drawer CRUD |
| `components/access-drawer.tsx` | Access form slide-over |
| `components/tracking-grid.tsx` | Add project; pass personnel |
| `app/personnel/page.tsx` | Wire panel |
| `app/access/page.tsx` | Wire panel |
| `app/tracking/page.tsx` | Pass personnel list |
| `app/signin/page.tsx` | Invite-only copy + error query |
| `auth.ts` | Allowlist gate + displayName sync when DB+auth |

### Task 1: Schema + seed types + data helpers
### Task 2: Personnel drawer + panel + page
### Task 3: Access drawer + panel + page
### Task 4: Project drawer create + selects; tracking Add
### Task 5: Auth callbacks + sign-in; verify on localhost Editor mode

**Verification:** Preview Editor can CRUD personnel/access, add project, assign preparers; Viewer read-only; localhost opens in Editor role.
