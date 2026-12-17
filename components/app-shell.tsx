"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ClipboardList,
  Gavel,
  LayoutDashboard,
  Menu,
  Shield,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_ROLES, ROLE_LABELS, type Feature } from "@/lib/auth/access";
import { useAppRole, type AppRole } from "@/components/role-context";
import { SupervisorTray } from "@/components/supervisor-tray";
import { UserMenu } from "@/components/user-menu";

const nav: ReadonlyArray<{
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  key: "dashboard" | "tracking" | "procurement" | "personnel" | "access";
  feature?: Feature;
}> = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, key: "dashboard" },
  { href: "/tracking", label: "Planning", icon: ClipboardList, key: "tracking" },
  { href: "/procurement", label: "Procurement", icon: Gavel, key: "procurement" },
  { href: "/personnel", label: "Personnel", icon: Users, key: "personnel" },
  { href: "/access", label: "Access", icon: Shield, key: "access", feature: "manage_access" },
];

type NavKey = (typeof nav)[number]["key"];

type AppShellProps = {
  children: React.ReactNode;
  active?: NavKey;
  badge?: string;
};

const STORAGE_KEY = "depw-sidebar-expanded";

export const AppShell = ({ children, active, badge }: AppShellProps) => {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { role, setRole, isPreview, can } = useAppRole();

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "0") setExpanded(false);
    if (saved === "1") setExpanded(true);
  }, []);

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  };

  const closeMobile = () => setMobileOpen(false);

  const NavLinks = ({ mobile = false }: { mobile?: boolean }) => (
    <nav className={cn("flex flex-1 flex-col gap-1", mobile ? "p-3" : "px-2 py-3")}>
      {nav
        .filter((item) => !item.feature || can(item.feature))
        .map((item) => {
        const Icon = item.icon;
        const isActive = active === item.key;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={closeMobile}
            title={item.label}
            className={cn(
              "group flex items-center gap-3 rounded-full transition-colors",
              mobile || expanded ? "px-3 py-2.5" : "justify-center px-2 py-2",
              isActive
                ? mobile || expanded
                  ? "bg-[var(--portal-accent-soft)] text-[var(--portal-accent)]"
                  : "text-[var(--portal-accent)]"
                : "text-[var(--portal-muted)] hover:text-[var(--portal-ink)]",
            )}
          >
            <span
              className={cn(
                "flex size-9 items-center justify-center rounded-full transition-colors",
                isActive
                  ? "bg-[var(--portal-accent)] text-white"
                  : "bg-transparent group-hover:bg-[var(--portal-soft)]",
              )}
            >
              <Icon className="size-4" aria-hidden />
            </span>
            {(mobile || expanded) && (
              <span className="text-sm font-medium">{item.label}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-dvh min-h-dvh flex-col overflow-hidden bg-[var(--portal-bg)] text-[var(--portal-ink)]">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--portal-line)] bg-[var(--portal-surface)] px-3 sm:px-4">
        <button
          type="button"
          className="rounded-md p-2 text-[var(--portal-muted)] hover:bg-[var(--portal-soft)] hover:text-[var(--portal-ink)]"
          onClick={() => {
            if (window.matchMedia("(min-width: 1024px)").matches) {
              toggleExpanded();
            } else {
              setMobileOpen(true);
            }
          }}
          aria-label="Toggle menu"
        >
          <Menu className="size-5" />
        </button>

        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/depw-logo.png"
            alt="Department of Engineering and Public Works"
            className="size-9 shrink-0 rounded-full object-cover"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">
              DEPW Planning Division
            </p>
            <p className="truncate text-[11px] text-[var(--portal-muted)]">
              Project Tracker
            </p>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {isPreview ? (
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AppRole)}
              className="max-w-[7.5rem] rounded-md border border-[var(--portal-line)] bg-white px-2 py-1.5 text-xs font-medium text-[var(--portal-ink)]"
              aria-label="Account status"
            >
              {APP_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-md border border-[var(--portal-line)] px-2.5 py-1.5 text-xs font-medium text-[var(--portal-ink)]">
              {ROLE_LABELS[role]}
            </span>
          )}
          <SupervisorTray />
          <UserMenu />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "hidden h-full shrink-0 flex-col border-r border-[var(--portal-line)] bg-[var(--portal-surface)] transition-[width] duration-200 lg:flex",
            expanded ? "w-56" : "w-[4.5rem]",
          )}
        >
          <NavLinks />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-black/30"
              aria-label="Close menu"
              onClick={closeMobile}
            />
            <aside className="absolute inset-y-0 left-0 flex w-[min(18rem,88vw)] flex-col bg-[var(--portal-surface)] shadow-xl">
              <div className="flex h-14 items-center justify-between border-b border-[var(--portal-line)] px-3">
                <p className="text-sm font-semibold">Menu</p>
                <button
                  type="button"
                  onClick={closeMobile}
                  className="rounded-md p-2 text-[var(--portal-muted)] hover:bg-[var(--portal-soft)]"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>
              <NavLinks mobile />
            </aside>
          </div>
        ) : null}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--portal-surface)]">
          {children}
        </main>
      </div>
    </div>
  );
};
