# Personnel Shell & Access Visibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add header profile Sign out with browser-session cookies, hide Access from viewers, and redesign Personnel with metrics, icon actions, expandable project lists, and Tracking deep-link highlights.

**Architecture:** Pure helpers for initials + assignment metrics; session-cookie Max-Age stripping around Auth.js responses (Auth.js has no first-class browser-session cookie); shell `UserMenu` + Access nav/route guards; Personnel expand UI fed by server-loaded projects; Tracking reads `?project=` for scroll + temporary highlight.

**Tech Stack:** Next.js App Router 16, Auth.js v5 (next-auth beta), React 19, Tailwind, Lucide, existing portal CSS variables.

**Spec:** `docs/superpowers/specs/2026-07-28-personnel-shell-access-design.md`

---

## File map

| File | Responsibility |
|------|----------------|
| `lib/user-initials.ts` | Derive 1–2 avatar initials from name/email |
| `lib/personnel/assignment-metrics.ts` | Assigned/pending/done + sorted project list per person |
| `lib/auth/session-cookie.ts` | Strip Max-Age/Expires from Auth.js session-token Set-Cookie headers |
| `app/api/auth/[...nextauth]/route.ts` | Wrap handlers so sign-in cookies become session cookies |
| `middleware.ts` | Access redirect for viewers (auth mode) + strip session cookies on responses when present |
| `components/user-menu.tsx` | Avatar + popover user card + Sign out |
| `components/providers.tsx` | Pass `sessionUser` into context or children props |
| `components/shell-user-context.tsx` | Lightweight context for name/email/isPreview (optional; props via AppShell also fine) |
| `components/app-shell.tsx` | Remove bell; UserMenu; filter Access nav |
| `app/layout.tsx` | Pass session user into Providers |
| `app/access/page.tsx` | Server redirect when session role is viewer; client gate for preview |
| `components/access-gate.tsx` | Preview-mode client redirect if `!canEdit` |
| `app/personnel/page.tsx` | Load projects + personnel |
| `components/personnel-panel.tsx` | Metrics columns, icons, expand rows |
| `app/tracking/page.tsx` | Pass `project` searchParam |
| `components/tracking-grid.tsx` | Scroll + highlight target row |

**Note:** This repo has no automated test runner. Pure helpers are verified with `npx tsx` assert scripts. UI is verified manually against the checklist at the end.

---

### Task 1: User initials helper

**Files:**
- Create: `lib/user-initials.ts`
- Create: `scripts/assert-user-initials.ts`

- [ ] **Step 1: Add helper**

```ts
// lib/user-initials.ts
export const getUserInitials = (
  name: string | null | undefined,
  email: string | null | undefined,
): string => {
  const trimmed = name?.trim();
  if (trimmed) {
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
    }
    return trimmed.slice(0, 2).toUpperCase();
  }
  const local = email?.trim().split("@")[0];
  if (local) return local.slice(0, 2).toUpperCase();
  return "?";
};
```

- [ ] **Step 2: Assert script**

```ts
// scripts/assert-user-initials.ts
import assert from "node:assert/strict";
import { getUserInitials } from "../lib/user-initials";

assert.equal(getUserInitials("Ada Lovelace", null), "AL");
assert.equal(getUserInitials("Madonna", null), "MA");
assert.equal(getUserInitials(null, "kopher@example.com"), "KO");
assert.equal(getUserInitials(null, null), "?");
console.log("user-initials ok");
```

- [ ] **Step 3: Run assert**

Run: `npx tsx scripts/assert-user-initials.ts`  
Expected: `user-initials ok`

- [ ] **Step 4: Commit**

```bash
git add lib/user-initials.ts scripts/assert-user-initials.ts
git commit -m "Add user initials helper for profile avatar."
```

---

### Task 2: Assignment metrics helper

**Files:**
- Create: `lib/personnel/assignment-metrics.ts`
- Create: `scripts/assert-assignment-metrics.ts`

- [ ] **Step 1: Add helper**

```ts
// lib/personnel/assignment-metrics.ts
import type { ProjectRow } from "@/lib/data/types";
import { PLANS_POWE_DONE_CODE } from "@/lib/process/steps";
import { getProjectStatusLabel } from "@/lib/process/status";

export type PersonnelProjectSummary = {
  id: string;
  publicId: string;
  name: string;
  location: string | null;
  approvedBudget: number | null;
  statusLabel: string;
  isDone: boolean;
};

export type PersonnelAssignmentMetrics = {
  assigned: number;
  pending: number;
  done: number;
  projects: PersonnelProjectSummary[];
};

const isAssignedTo = (p: ProjectRow, personId: string) =>
  p.powePreparerId === personId || p.plansPreparerId === personId;

const isDone = (p: ProjectRow) => Boolean(p.completionByCode[PLANS_POWE_DONE_CODE]);

export const getAssignmentMetrics = (
  personId: string,
  projects: ProjectRow[],
): PersonnelAssignmentMetrics => {
  const assignedProjects = projects.filter((p) => isAssignedTo(p, personId));
  const summaries: PersonnelProjectSummary[] = assignedProjects.map((p) => ({
    id: p.id,
    publicId: p.publicId,
    name: p.name,
    location: p.location,
    approvedBudget: p.approvedBudget,
    statusLabel: getProjectStatusLabel(p),
    isDone: isDone(p),
  }));

  summaries.sort((a, b) => {
    if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
    return a.publicId.localeCompare(b.publicId);
  });

  const done = summaries.filter((s) => s.isDone).length;
  return {
    assigned: summaries.length,
    pending: summaries.length - done,
    done,
    projects: summaries,
  };
};
```

- [ ] **Step 2: Assert script**

```ts
// scripts/assert-assignment-metrics.ts
import assert from "node:assert/strict";
import { getAssignmentMetrics } from "../lib/personnel/assignment-metrics";
import type { ProjectRow } from "../lib/data/types";

const base = {
  ldfYear: 2025,
  section: "Horizontal" as const,
  poweAmount: null,
  powePreparerId: null,
  plansPreparerId: null,
  powePreparerName: null,
  plansPreparerName: null,
  holdReason: null,
  remarks: null,
  percentComplete: 0,
  completionByCode: {} as Record<string, string>,
  currentStepCode: null,
  isAbcComplete: false,
};

const pending: ProjectRow = {
  ...base,
  id: "1",
  publicId: "HOR-25-02",
  name: "Pending Rd",
  location: "A",
  approvedBudget: 1,
  powePreparerId: "p1",
  completionByCode: {},
};

const done: ProjectRow = {
  ...base,
  id: "2",
  publicId: "HOR-25-01",
  name: "Done Rd",
  location: "B",
  approvedBudget: 2,
  plansPreparerId: "p1",
  completionByCode: { plans_powe_done: "2025-01-01T00:00:00.000Z" },
};

const m = getAssignmentMetrics("p1", [done, pending]);
assert.equal(m.assigned, 2);
assert.equal(m.done, 1);
assert.equal(m.pending, 1);
assert.deepEqual(
  m.projects.map((p) => p.publicId),
  ["HOR-25-02", "HOR-25-01"],
);
console.log("assignment-metrics ok");
```

- [ ] **Step 3: Run assert**

Run: `npx tsx scripts/assert-assignment-metrics.ts`  
Expected: `assignment-metrics ok`

- [ ] **Step 4: Commit**

```bash
git add lib/personnel/assignment-metrics.ts scripts/assert-assignment-metrics.ts
git commit -m "Add personnel assignment metrics helper."
```

---

### Task 3: Browser session cookies for Auth.js

**Files:**
- Create: `lib/auth/session-cookie.ts`
- Create: `scripts/assert-session-cookie.ts`
- Modify: `app/api/auth/[...nextauth]/route.ts`
- Modify: `middleware.ts` (cookie strip only in this task; Access redirect in Task 5)

Auth.js always sets `Max-Age` on the session cookie. Strip `Max-Age` / `Expires` from session-token cookies (but never strip `Max-Age=0` deletion cookies) so the browser treats them as session cookies.

- [ ] **Step 1: Cookie helper**

```ts
// lib/auth/session-cookie.ts
const SESSION_TOKEN_RE = /(?:^|,\s*)(?:__Secure-)?authjs\.session-token(?:\.\d+)?=/i;

export const isSessionTokenSetCookie = (header: string): boolean =>
  SESSION_TOKEN_RE.test(header) || /session-token/i.test(header);

export const stripSessionCookiePersistence = (setCookie: string): string => {
  if (!isSessionTokenSetCookie(setCookie)) return setCookie;
  if (/;\s*Max-Age=0(?:;|$)/i.test(setCookie)) return setCookie;
  return setCookie
    .replace(/;\s*Max-Age=\d+/gi, "")
    .replace(/;\s*Expires=[^;]*/gi, "");
};

export const withSessionCookies = (response: Response): Response => {
  const raw = response.headers.getSetCookie?.() ?? [];
  if (raw.length === 0) {
    const single = response.headers.get("set-cookie");
    if (!single) return response;
    const next = new Response(response.body, response);
    next.headers.delete("set-cookie");
    next.headers.append(
      "set-cookie",
      stripSessionCookiePersistence(single),
    );
    return next;
  }
  const next = new Response(response.body, response);
  next.headers.delete("set-cookie");
  for (const cookie of raw) {
    next.headers.append("set-cookie", stripSessionCookiePersistence(cookie));
  }
  return next;
};
```

- [ ] **Step 2: Assert script**

```ts
// scripts/assert-session-cookie.ts
import assert from "node:assert/strict";
import {
  stripSessionCookiePersistence,
} from "../lib/auth/session-cookie";

const persistent =
  "authjs.session-token=abc; Path=/; HttpOnly; Max-Age=2592000; Expires=Wed, 01 Jan 2030 00:00:00 GMT";
const stripped = stripSessionCookiePersistence(persistent);
assert.equal(/Max-Age=/i.test(stripped), false);
assert.equal(/Expires=/i.test(stripped), false);
assert.match(stripped, /authjs\.session-token=abc/);

const deleted =
  "authjs.session-token=; Path=/; Max-Age=0";
assert.equal(stripSessionCookiePersistence(deleted), deleted);
console.log("session-cookie ok");
```

- [ ] **Step 3: Run assert**

Run: `npx tsx scripts/assert-session-cookie.ts`  
Expected: `session-cookie ok`

- [ ] **Step 4: Wrap auth route handlers**

Replace `app/api/auth/[...nextauth]/route.ts` with:

```ts
import { handlers } from "@/auth";
import { withSessionCookies } from "@/lib/auth/session-cookie";

export const GET = async (req: Request) =>
  withSessionCookies(await handlers.GET(req));

export const POST = async (req: Request) =>
  withSessionCookies(await handlers.POST(req));
```

- [ ] **Step 5: Commit**

```bash
git add lib/auth/session-cookie.ts scripts/assert-session-cookie.ts "app/api/auth/[...nextauth]/route.ts"
git commit -m "Use browser session cookies for Auth.js session token."
```

---

### Task 4: UserMenu + shell header (remove bell)

**Files:**
- Create: `components/user-menu.tsx`
- Modify: `components/providers.tsx`
- Modify: `app/layout.tsx`
- Modify: `components/app-shell.tsx`

- [ ] **Step 1: Extend Providers with session user**

```tsx
// components/providers.tsx
"use client";

import { createContext, useContext } from "react";
import { RoleProvider, type AppRole } from "@/components/role-context";

export type ShellUser = {
  name: string | null;
  email: string | null;
};

const ShellUserContext = createContext<ShellUser | null>(null);

export const useShellUser = () => useContext(ShellUserContext);

type ProvidersProps = {
  children: React.ReactNode;
  isPreview?: boolean;
  initialRole?: AppRole;
  shellUser?: ShellUser | null;
};

export const Providers = ({
  children,
  isPreview = true,
  initialRole,
  shellUser = null,
}: ProvidersProps) => {
  return (
    <ShellUserContext.Provider value={shellUser}>
      <RoleProvider isPreview={isPreview} initialRole={initialRole}>
        {children}
      </RoleProvider>
    </ShellUserContext.Provider>
  );
};
```

- [ ] **Step 2: Pass user from layout**

In `app/layout.tsx`, after `auth()`:

```tsx
const shellUser = session?.user
  ? {
      name: session.user.name ?? null,
      email: session.user.email ?? null,
    }
  : isPreview
    ? { name: "Preview User", email: "preview@local" }
    : null;

// ...
<Providers
  isPreview={preview}
  initialRole={initialRole}
  shellUser={shellUser}
>
```

Fix: use `preview` not `isPreview` to match existing variable name in layout.

- [ ] **Step 3: Create UserMenu**

```tsx
// components/user-menu.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { getUserInitials } from "@/lib/user-initials";
import { useAppRole } from "@/components/role-context";
import { useShellUser } from "@/components/providers";
import { cn } from "@/lib/utils";

export const UserMenu = () => {
  const user = useShellUser();
  const { role, isPreview, setRole } = useAppRole();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const name = user?.name ?? null;
  const email = user?.email ?? null;
  const initials = getUserInitials(name, email);
  const roleLabel = role === "secretary" ? "Editor" : "Viewer";

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const onSignOut = async () => {
    setOpen(false);
    if (isPreview) {
      window.localStorage.removeItem("depw-preview-role");
      setRole("secretary");
      router.push("/");
      return;
    }
    await signOut({ redirectTo: "/" });
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex size-8 items-center justify-center rounded-full bg-[var(--portal-accent-soft)] text-xs font-semibold text-[var(--portal-accent)] hover:opacity-90"
        aria-label="Account menu"
        aria-expanded={open}
      >
        {initials}
      </button>
      {open ? (
        <div
          className={cn(
            "absolute right-0 z-50 mt-2 w-64 rounded-lg border border-[var(--portal-line)]",
            "bg-[var(--portal-surface)] p-3 shadow-lg",
          )}
          role="menu"
        >
          <p className="truncate text-sm font-semibold text-[var(--portal-ink)]">
            {name ?? "Signed in"}
          </p>
          <p className="truncate text-xs text-[var(--portal-muted)]">
            {email ?? "—"}
          </p>
          <p className="mt-1 text-xs text-[var(--portal-muted)]">{roleLabel}</p>
          <button
            type="button"
            role="menuitem"
            onClick={onSignOut}
            className="mt-3 w-full rounded-md border border-[var(--portal-line)] px-3 py-2 text-sm font-medium text-[var(--portal-ink)] hover:bg-[var(--portal-soft)]"
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
};
```

If `signOut` from `next-auth/react` requires `SessionProvider`, prefer a form POST to `/api/auth/signout` or a server action instead — match whatever works without adding SessionProvider. Fallback:

```tsx
const onSignOut = async () => {
  setOpen(false);
  if (isPreview) {
    window.localStorage.removeItem("depw-preview-role");
    setRole("secretary");
    router.push("/");
    return;
  }
  window.location.href = "/api/auth/signout?callbackUrl=/";
};
```

Use the fallback if React client `signOut` fails without SessionProvider.

- [ ] **Step 4: Wire AppShell header**

In `components/app-shell.tsx`:
- Remove `Bell` import and bell button
- Remove the placeholder `E`/`V` circle
- Import and render `<UserMenu />` after the role badge
- Keep role badge/select as-is

- [ ] **Step 5: Manual check**

Run: `npm run dev` → open app → click avatar → see name/email/role + Sign out; confirm bell is gone.

- [ ] **Step 6: Commit**

```bash
git add components/user-menu.tsx components/providers.tsx components/app-shell.tsx app/layout.tsx
git commit -m "Add header profile menu and remove notifications bell."
```

---

### Task 5: Hide Access from viewers

**Files:**
- Modify: `components/app-shell.tsx`
- Create: `components/access-gate.tsx`
- Modify: `app/access/page.tsx`
- Modify: `middleware.ts`

- [ ] **Step 1: Filter nav**

In `AppShell` `NavLinks`:

```tsx
const { role, setRole, isPreview, canEdit } = useAppRole();

// inside map:
{nav
  .filter((item) => item.key !== "access" || canEdit)
  .map((item) => {
    // existing Link render
  })}
```

- [ ] **Step 2: Access gate for preview**

```tsx
// components/access-gate.tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppRole } from "@/components/role-context";

export const AccessGate = ({ children }: { children: React.ReactNode }) => {
  const { canEdit, isPreview } = useAppRole();
  const router = useRouter();

  useEffect(() => {
    if (!canEdit) router.replace("/tracking");
  }, [canEdit, router]);

  if (!canEdit) {
    return (
      <p className="p-6 text-sm text-[var(--portal-muted)]">Redirecting…</p>
    );
  }
  // isPreview unused except documenting that gate covers preview role flips
  void isPreview;
  return children;
};
```

- [ ] **Step 3: Access page server + gate**

```tsx
// app/access/page.tsx
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccessPanel } from "@/components/access-panel";
import { AccessGate } from "@/components/access-gate";
import { AppShell } from "@/components/app-shell";
import { getAllowlist } from "@/lib/data/projects";
import { isAuthConfigured } from "@/lib/env";

export default async function AccessPage() {
  if (isAuthConfigured()) {
    const session = await auth();
    if (session?.user?.role === "division_head") {
      redirect("/tracking");
    }
  }

  const allowlist = await getAllowlist();

  return (
    <AppShell active="access">
      <AccessGate>
        <AccessPanel allowlist={allowlist} />
      </AccessGate>
    </AppShell>
  );
}
```

- [ ] **Step 4: Manual check**

Preview: switch to Viewer → Access disappears; visit `/access` → redirects to Tracking. Switch to Editor → Access returns.

- [ ] **Step 5: Commit**

```bash
git add components/app-shell.tsx components/access-gate.tsx app/access/page.tsx
git commit -m "Restrict Access tab and route to editors only."
```

---

### Task 6: Personnel table metrics, icons, expand

**Files:**
- Modify: `app/personnel/page.tsx`
- Modify: `components/personnel-panel.tsx`

- [ ] **Step 1: Load projects on personnel page**

```tsx
// app/personnel/page.tsx
import { AppShell } from "@/components/app-shell";
import { PersonnelPanel } from "@/components/personnel-panel";
import { getAllPersonnel, getProjects } from "@/lib/data/projects";

export default async function PersonnelPage() {
  const [personnel, projects] = await Promise.all([
    getAllPersonnel(),
    getProjects(),
  ]);

  return (
    <AppShell active="personnel">
      <PersonnelPanel personnel={personnel} projects={projects} />
    </AppShell>
  );
}
```

- [ ] **Step 2: Redesign PersonnelPanel**

Key behaviors to implement in `components/personnel-panel.tsx`:

1. Props: `personnel: SeedPersonnel[]`, `projects: ProjectRow[]`
2. Table headers: Name, Assigned, Pending, Done, Actions (if `canEdit`)
3. Per row: `const m = getAssignmentMetrics(p.id, projects)`
4. `expandedIds: Set<string>` (or `Record<string, boolean>`); toggle on row click
5. Actions: Lucide `Pencil` / `X` with `e.stopPropagation()`; same edit/deactivate logic as today
6. Expanded `<tr>` with `colSpan` containing nested table/list:
   - Columns: ID, Title (Link to `/tracking?project=${publicId}`), Location, Budget (use same `toLocaleString("en-PH")` money helper as tracking), Status
   - Empty: “No assigned projects.”
7. Remove Notes and Status columns

Skeleton for expand row:

```tsx
{expanded.has(p.id) ? (
  <tr key={`${p.id}-projects`} className="border-t border-[var(--portal-line)] bg-[var(--portal-soft)]/40">
    <td colSpan={canEdit ? 5 : 4} className="px-4 py-3">
      {m.projects.length === 0 ? (
        <p className="text-sm text-[var(--portal-muted)]">No assigned projects.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs uppercase text-[var(--portal-muted)]">
              <th className="py-1 pr-3 font-semibold">ID</th>
              <th className="py-1 pr-3 font-semibold">Title</th>
              <th className="py-1 pr-3 font-semibold">Location</th>
              <th className="py-1 pr-3 font-semibold">Budget</th>
              <th className="py-1 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {m.projects.map((proj) => (
              <tr key={proj.id} className="border-t border-[var(--portal-line)]/60">
                <td className="py-2 pr-3 font-mono text-xs">{proj.publicId}</td>
                <td className="py-2 pr-3">
                  <Link
                    href={`/tracking?project=${encodeURIComponent(proj.publicId)}`}
                    className="font-medium text-[var(--portal-accent)] hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {proj.name}
                  </Link>
                </td>
                <td className="py-2 pr-3 text-[var(--portal-muted)]">
                  {proj.location ?? "—"}
                </td>
                <td className="py-2 pr-3">
                  {proj.approvedBudget == null
                    ? "—"
                    : Number(proj.approvedBudget).toLocaleString("en-PH", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                </td>
                <td className="py-2">{proj.statusLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </td>
  </tr>
) : null}
```

Use `Fragment` to wrap main row + expand row (`<>...</>`).

- [ ] **Step 3: Manual check**

Personnel → metrics visible; expand shows pending then done; pencil/X do not toggle expand; Notes/Status gone.

- [ ] **Step 4: Commit**

```bash
git add app/personnel/page.tsx components/personnel-panel.tsx
git commit -m "Redesign Personnel with metrics and expandable projects."
```

---

### Task 7: Tracking deep-link highlight

**Files:**
- Modify: `app/tracking/page.tsx`
- Modify: `components/tracking-grid.tsx`

- [ ] **Step 1: Pass search param from page**

```tsx
// app/tracking/page.tsx
import { AppShell } from "@/components/app-shell";
import { TrackingGrid } from "@/components/tracking-grid";
import {
  getAllPersonnel,
  getAvailableYears,
  getProjects,
} from "@/lib/data/projects";

type TrackingPageProps = {
  searchParams: Promise<{ project?: string }>;
};

export default async function TrackingPage({ searchParams }: TrackingPageProps) {
  const [{ project: focusPublicId }, projects, years, personnel] =
    await Promise.all([
      searchParams,
      getProjects(),
      getAvailableYears(),
      getAllPersonnel(),
    ]);

  return (
    <AppShell active="tracking">
      <TrackingGrid
        projects={projects}
        years={years}
        personnel={personnel}
        focusPublicId={focusPublicId}
      />
    </AppShell>
  );
}
```

- [ ] **Step 2: Highlight in TrackingGrid**

Extend props:

```tsx
type TrackingGridProps = {
  projects: ProjectRow[];
  years: number[];
  personnel: SeedPersonnel[];
  focusPublicId?: string;
};
```

Add state + effect:

```tsx
const [highlightPublicId, setHighlightPublicId] = useState<string | null>(
  focusPublicId ?? null,
);
const focusDone = useRef(false);

useEffect(() => {
  if (!focusPublicId || focusDone.current) return;
  const el = document.querySelector(
    `[data-public-id="${CSS.escape(focusPublicId)}"]`,
  );
  if (!(el instanceof HTMLElement)) return;
  focusDone.current = true;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  setHighlightPublicId(focusPublicId);
  const t = window.setTimeout(() => setHighlightPublicId(null), 2500);
  return () => window.clearTimeout(t);
}, [focusPublicId, filteredSorted]);
```

On each `<tr>`:

```tsx
<tr
  key={p.id}
  data-public-id={p.publicId}
  className={cn(
    "group cursor-pointer hover:bg-[var(--portal-row-hover)]",
    highlightPublicId === p.publicId &&
      "bg-[var(--portal-accent-soft)] ring-2 ring-inset ring-[var(--portal-accent)]",
  )}
  ...
>
```

Do **not** open the drawer from this effect.

- [ ] **Step 3: Manual check**

From Personnel expand → click title → lands on Tracking, row scrolls into view and highlights briefly.

- [ ] **Step 4: Commit**

```bash
git add app/tracking/page.tsx components/tracking-grid.tsx
git commit -m "Highlight tracking row from personnel project deep link."
```

---

### Task 8: End-to-end smoke + fix build

- [ ] **Step 1: Build**

Run: `npm run build`  
Expected: success (fix TypeScript errors if any)

- [ ] **Step 2: Manual checklist**

1. Avatar → user card → Sign out works (preview: returns home / clears role storage)
2. Bell gone
3. Viewer: no Access nav; `/access` redirects
4. Personnel columns: Name, Assigned, Pending, Done, Actions
5. Expand: pending projects before done; fields = id, title, location, budget, status
6. Title link → Tracking highlight
7. Pencil / X stop expand toggle

- [ ] **Step 3: Final commit if fixes were needed**

```bash
git add -A
git commit -m "Fix smoke issues for personnel shell Access work."
```

(Only commit if there are fix changes.)

---

## Spec coverage self-check

| Spec item | Task |
|-----------|------|
| Remove bell; avatar initials; popover; Sign out | Task 4 |
| Session cookie ends on browser close | Task 3 |
| Access hidden + route guard | Task 5 |
| Personnel metrics columns; remove Notes/Status | Task 6 |
| Pencil / X icons; stopPropagation | Task 6 |
| Expand project list sorted pending→done | Task 2 + 6 |
| Fields: id, title, location, budget, status | Task 6 |
| Title → tracking highlight, no drawer | Task 7 |
| Metrics = dashboard rules | Task 2 |

## Placeholder / consistency check

- `PLANS_POWE_DONE_CODE` = `plans_powe_done` (matches `lib/process/steps.ts`)
- `ShellUser` / `useShellUser` naming consistent across Tasks 4–5
- `focusPublicId` prop naming consistent across Task 7
- Sign-out fallback documented if `next-auth/react` needs SessionProvider
