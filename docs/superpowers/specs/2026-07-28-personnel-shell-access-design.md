# Personnel, shell profile, and Access visibility

**Date:** 2026-07-28  
**Status:** Approved for planning  
**Approach:** Single pass — header/session/Access guards + Personnel table redesign together

## Goal

Improve portal chrome and Personnel so editors can sign out safely, see assignment metrics and per-person project lists, jump into Tracking by project, and keep the Access allowlist UI editor-only.

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| Session end | End Auth.js session when the **browser** closes (session cookie; no long-lived Max-Age) |
| Logout UI | Header avatar (initials) → popover user card → Sign out; remove bell |
| Logout placement | Top header, right of role badge |
| Metrics | Same as dashboard: assigned = POWE or Plans preparer; Done = Plans/POWE step complete; Pending = assigned − done |
| Tracking deep link | `/tracking?project=<publicId>` → scroll + temporary row highlight; **no** drawer |
| Access | Hidden from viewers in nav; direct `/access` redirects viewers away |
| Ship shape | One change set for shell + Personnel |

## Out of scope

- Persisting personnel CRUD to Neon
- Idle timeout / sign-out on single-tab close while other tabs remain
- Opening Project drawer from Personnel project links
- Changing Access table columns or allowlist persistence

---

## 1. Header profile and Sign out

### Behavior

- Remove the notification bell from `AppShell` header.
- Right side order: existing role badge (and preview role switcher when applicable) → **profile avatar**.
- Avatar shows 1–2 initials derived from display name, else email local-part.
- Click opens a popover (“bubble”) user card:
  - Display name
  - Email
  - Role label (Editor / Viewer)
  - **Sign out** button
- Sign out calls Auth.js `signOut` with redirect to `/` (or `/signin` when auth is configured).
- Preview mode (auth env missing): avatar still works; Sign out clears preview role storage and navigates home / tracking as appropriate.

### Data plumbing

- Root layout already calls `auth()` when configured. Pass `{ name, email }` (and role already via `initialRole`) into `Providers` → `AppShell` / new `UserMenu`.
- Prefer props over adding a client `SessionProvider` fetch unless session updates mid-page become necessary.

### Files

- New: `components/user-menu.tsx`
- Update: `components/app-shell.tsx`, `components/providers.tsx`, `app/layout.tsx`
- Reference (existing unused pattern): `components/site-header.tsx` `signOut`

---

## 2. Session ends when browser closes

### Behavior

- Configure Auth.js so the session token cookie is a **browser session cookie** (omit persistent `Max-Age` / do not use multi-day cookie lifetime).
- Closing the browser clears the cookie; next visit requires Google sign-in again.
- Closing one tab while another same-origin tab stays open typically keeps the cookie until the browser session ends — accepted limitation of option A.

### Files

- Update: `auth.config.ts` (and `auth.ts` if cookie options must live with the Node config)

### Preview mode

- No Auth.js cookie; no change beyond Sign out UX above.

---

## 3. Access tab — editors only

### Behavior

- `canEdit` is `role === "secretary"` (Editor). Viewers are `division_head`.
- Sidebar: omit Access link when `!canEdit` (desktop + mobile nav).
- Route guard: viewers requesting `/access` redirect to `/tracking` (server page or middleware). Honor preview role the same way via existing role context on the client only for nav; server redirect uses session role when auth is on, and allows Access in preview only when preview role is Editor (if server cannot know preview role, client redirect on Access page is acceptable as a secondary guard).

### Files

- Update: `components/app-shell.tsx`, `app/access/page.tsx` and/or `middleware.ts`

---

## 4. Personnel table redesign

### Columns

| Column | Content |
|--------|---------|
| Name | `displayName` |
| Assigned | count |
| Pending | assigned − done |
| Done | Plans/POWE complete count |
| Actions | editors only: pencil (edit), X (deactivate) |

- Remove **Notes** and **Status** columns from the table.
- Personnel drawer may retain notes / active for editors; not shown as table columns.

### Metrics rules

Reuse dashboard logic (`lib/data/metrics.ts`):

- **Assigned:** projects where `powePreparerId === person.id` OR `plansPreparerId === person.id`
- **Done:** assigned projects with `completionByCode[PLANS_POWE_DONE_CODE]`
- **Pending:** `assigned - done`

### Actions

- Lucide `Pencil` and `X` (or `Trash2` / close) icon buttons; accessible `aria-label`s.
- Clicks on actions **must not** toggle row expand (`stopPropagation`).
- Soft-delete / deactivate behavior unchanged (confirm, set `isActive: false`).

### Expandable project list

- Clicking the row (outside action buttons) toggles an expanded panel under that person. Multiple rows may stay open at once (simpler than accordion-only).
- Nested list: **one project per row**.
- Fields per project: **publicId**, **title** (`name`), **location**, **budget** (approved budget), **recent status** (`getProjectStatusLabel`).
- Sort: unfinished first (not Plans/POWE done), then finished last. Within each group, stable sort by `publicId` or name.
- Project **title** links to `/tracking?project=<publicId>`.

### Data

- `app/personnel/page.tsx` loads personnel **and** projects (or precomputed per-person metrics + project lists) and passes them into `PersonnelPanel`.
- No new schema.

### Files

- Update: `components/personnel-panel.tsx`, `app/personnel/page.tsx`
- Optionally extract small helper next to `metrics.ts` for assigned/pending/done + project list per person to avoid duplicating filter logic.

---

## 5. Tracking deep link highlight

### Behavior

- `TrackingGrid` (or tracking page) reads `searchParams.project` = `publicId`.
- On mount / when param present: find matching row, `scrollIntoView({ block: "center" })`, apply a temporary highlight class (e.g. 2–3s), then remove.
- Do **not** open the project drawer.
- Invalid / missing id: no-op (no error toast required).

### Files

- Update: `components/tracking-grid.tsx` and/or `app/tracking/page.tsx` to pass the query param

---

## Error handling & edge cases

- Person with zero assignments: metrics show `0`; expand shows empty state (“No assigned projects”).
- Inactive personnel: remain in list with reduced opacity if currently shown; metrics still computed from assignments.
- Viewer on Personnel: can expand and follow project links; no Actions column.
- Preview mode Sign out: must not call Google sign-out if there is no session; navigate only.

## Testing (manual)

1. Editor: avatar → card → Sign out; re-open browser after full close → must sign in again (auth configured).
2. Viewer: Access absent from nav; `/access` redirects away.
3. Personnel: columns show Assigned / Pending / Done; Notes/Status gone; pencil/X only for editors.
4. Expand person → projects sorted pending→done; fields match; title navigates to Tracking with highlight.
5. Action icons do not expand/collapse the row.

## Architecture sketch

```
layout (auth user) → Providers → AppShell → UserMenu (signOut)
                              → Access nav gated by canEdit
personnel page (personnel + projects) → PersonnelPanel
  → expand → project rows → Link /tracking?project=publicId
tracking page (?project) → TrackingGrid scroll + highlight
auth.config → session cookie (browser session)
```
