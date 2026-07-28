# Personnel, Access & Project Create — Design

**Date:** 2026-07-28  
**Status:** Approved for implementation planning  
**Parent:** `2026-07-28-depw-ldf-monitoring-design.md`  
**Approach:** Extend current drawers + hybrid data layer (preview seed vs Neon)

## 1. Goal

Give Editors (`secretary`) full management of **personnel** and **access (allowlist)**, plus **create project** from the tracking sheet by reusing the existing project edit drawer. Viewers remain read-only. Google sign-in stays allowlist-first; usernames always mirror the Google display name.

## 2. Decisions (locked)

| Topic | Choice |
|-------|--------|
| Access model | Allowlist-first: Editor adds Gmail + role; only active allowlisted emails can Google-sign-in |
| Username | Locked to Google display name; synced on each successful login; not editable on Access |
| Project assignment | Only via Tracking project editor (personnel selects). No assign UI on Personnel |
| Persistence | Hybrid: in-memory/seed when DB unset; Neon + Server Actions when `DATABASE_URL` configured; allowlist gate when auth configured |
| Access roles on add/edit | Both `secretary` (Editor) and `division_head` (Viewer) |
| Delete | Soft-delete via `is_active = false` |

## 3. Data model changes

### 3.1 `allowlist` (extend)

| Column | Notes |
|--------|--------|
| id | UUID PK (existing) |
| email | unique, normalized lowercase (existing) |
| role | `secretary` \| `division_head` (existing) |
| display_name | **new**, nullable text — “username”; written only from Google `profile.name` on sign-in/session refresh |
| is_active | soft-delete (existing) |
| created_at / updated_at | existing |

Before first login, Access shows username as “—”.

### 3.2 `personnel` (unchanged shape)

`display_name`, `notes`, `is_active`, timestamps. Soft-delete hides from preparer dropdowns; historical project FKs remain.

### 3.3 `projects` (behavior only)

`powe_preparer_id` / `plans_preparer_id` set via personnel selects in `ProjectDrawer` (create + edit). No schema change required for this feature.

## 4. Auth & sign-in

When Auth.js Google is configured:

1. **Continue with Google** on `/signin` is the only signup/login path (invite-only copy).
2. `signIn` callback: reject if email is missing from allowlist or `is_active = false`.
3. On success: sync `allowlist.display_name` ← Google display name; attach `role` to JWT/session.
4. Denied users return to `/signin` with a clear “access not granted” message.

When auth is **not** configured (preview): existing preview entry + `RoleProvider` Editor/Viewer toggle; no allowlist gate.

**Out of scope here:** Auth.js Drizzle adapter tables (sessions stay JWT); email invite notifications; bootstrap env seeding UI (env bootstrap may still exist for first secretary).

## 5. UI

### 5.1 Tracking (`/tracking`)

- Editor-only **Add project** control opens `ProjectDrawer` in **create** mode (empty draft).
- On save (create): allocate `public_id` via existing `buildPublicId` rules; persist via hybrid layer.
- Edit / Delete unchanged (context menu + drawer). Project delete stays **hard remove** (confirm → remove row / DB delete); projects have no `is_active` flag. Soft-delete applies only to personnel and allowlist.
- Preparer fields: **active personnel** `<select>`s bound to ids (and denormalized names for display).

### 5.2 Personnel (`/personnel`)

- Table: name, notes, active; Editor: Add / Edit / Delete (soft).
- **PersonnelDrawer** (same slide-over pattern as projects): `display_name`, `notes` (and active on edit).
- No project list or assignment controls.

### 5.3 Access (`/access`)

- Replace placeholder with table: username (read-only), Gmail, role, active.
- Editor: Add / Edit / Delete (soft).
- **AccessDrawer**: email + role (+ active on edit). Username display-only (synced name or “—”).

### 5.4 Sign-in (`/signin`)

- Primary CTA: **Continue with Google**.
- Copy: access is invite-only / allowlisted.
- Preview bypass when auth not configured.

## 6. Architecture & data flow

```
UI drawers (Project | Personnel | Access)
  → Server Actions (Zod + Editor role check)
  → if DATABASE_URL: Drizzle / Neon
  → else: in-memory store seeded from data/seed.json
```

- Shared getters in `lib/data/*` used by pages.
- Mutations branch preview vs DB inside actions.
- Preview mutations match today’s tracking session lifetime (no localStorage in this scope).
- Server guards: Editor-only mutations; Zod for email, role enum, non-empty names; duplicate allowlist email → field error.

### Soft-delete rules

- Soft-deleted personnel excluded from preparer dropdowns; projects that already reference them keep FK + stored name snapshot.
- Soft-deleted allowlist emails cannot sign in.
- Confirm dialog before soft-delete.

### Errors

- Not allowlisted → sign-in error message; contact an editor.
- Save failure → keep drawer open; show inline/toast error.
- Duplicate email → inline validation on Access drawer.

## 7. Scope

**In scope**

- Personnel CRUD + soft delete
- Access CRUD + soft delete; username read-only from Google
- Tracking Add project via same `ProjectDrawer` (create mode)
- Project drawer preparer → personnel selects
- Allowlist gate + `display_name` sync when auth/DB live
- Hybrid preview path without Neon

**Out of scope**

- Hard delete / cascade cleanup
- localStorage for preview
- Auth.js DB adapter
- Dashboard redesign
- Email invites / notifications
- Project assignment UI on Personnel page

## 8. Verification

1. **Preview:** Add/edit/soft-delete personnel; add/edit/soft-delete allowlist row; Add project from Tracking; assign preparers via selects; Viewer cannot mutate.
2. **Auth + DB:** Non-allowlisted Google denied; allowlisted user signs in and username appears on Access; Editor CRUD survives refresh.
3. **Create project:** New row appears on tracking sheet with valid `public_id` and section/year fields.
