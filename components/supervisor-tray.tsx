"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, UserPlus } from "lucide-react";
import { markNotificationsReadAction } from "@/app/actions/notifications";
import { useAppRole } from "@/components/role-context";
import type { NotificationFeed } from "@/lib/notifications/feed";
import { cn } from "@/lib/utils";

const POLL_MS = 60_000;

const timeAgo = (iso: string): string => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
};

export const SupervisorTray = () => {
  const { can } = useAppRole();
  const enabled = can("notifications");
  const pathname = usePathname();
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      setFeed((await res.json()) as NotificationFeed);
    } catch {
      // Keep the last feed; next poll retries.
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void load();
    const t = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(t);
  }, [enabled, load, pathname]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  if (!enabled) return null;

  const markRead = async (ids?: string[]) => {
    const result = await markNotificationsReadAction(ids);
    if (result.ok) void load();
  };

  const unread = feed?.unreadCount ?? 0;
  const unassigned = feed?.unassignedCount ?? 0;

  return (
    <div className="flex items-center gap-2" ref={rootRef}>
      {can("unassigned_counter") ? (
        <Link
          href="/tracking?unassigned=1"
          title="Planning projects with no estimator"
          className={cn(
            "hidden items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium sm:inline-flex",
            unassigned > 0
              ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              : "border-[var(--portal-line)] text-[var(--portal-muted)]",
          )}
        >
          <UserPlus className="size-3.5" aria-hidden />
          Unassigned {unassigned}
        </Link>
      ) : null}

      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            if (!open) void load();
          }}
          className="relative flex size-8 items-center justify-center rounded-full text-[var(--portal-muted)] hover:bg-[var(--portal-soft)] hover:text-[var(--portal-ink)]"
          aria-label={`Alerts (${unread} unread)`}
          aria-expanded={open}
        >
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-4 font-semibold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </button>

        {open ? (
          <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-[var(--portal-line)] bg-[var(--portal-surface)] shadow-lg">
            <div className="flex items-center justify-between border-b border-[var(--portal-line)] px-3 py-2">
              <p className="text-sm font-semibold">Project alerts</p>
              {unread > 0 ? (
                <button
                  type="button"
                  onClick={() => void markRead()}
                  className="text-xs font-medium text-[var(--portal-accent)] hover:underline"
                >
                  Mark all read
                </button>
              ) : null}
            </div>
            <Link
              href="/tracking?unassigned=1"
              onClick={() => setOpen(false)}
              className="flex items-center justify-between border-b border-[var(--portal-line)] bg-amber-50/60 px-3 py-2 text-xs text-amber-900 hover:bg-amber-50 sm:hidden"
            >
              <span>Unassigned projects</span>
              <span className="font-semibold">{unassigned}</span>
            </Link>
            <ul className="max-h-[60vh] overflow-y-auto">
              {!feed || feed.items.length === 0 ? (
                <li className="px-3 py-6 text-center text-sm text-[var(--portal-muted)]">
                  No alerts yet.
                </li>
              ) : (
                feed.items.map((item) => (
                  <li
                    key={item.id}
                    className={cn(
                      "border-b border-[var(--portal-line)] px-3 py-2.5 last:border-b-0",
                      !item.read && "bg-[var(--portal-accent-soft)]/40",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium">{item.title}</p>
                      <span className="shrink-0 text-[11px] text-[var(--portal-muted)]">
                        {timeAgo(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--portal-muted)]">{item.body}</p>
                    {item.emailError ? (
                      <p className="mt-0.5 text-[11px] text-amber-700">
                        Email not sent: {item.emailError}
                      </p>
                    ) : null}
                    <div className="mt-1.5 flex gap-3 text-xs font-medium">
                      {item.assignHref ? (
                        <Link
                          href={item.assignHref}
                          onClick={() => {
                            setOpen(false);
                            void markRead([item.id]);
                          }}
                          className="text-amber-800 hover:underline"
                        >
                          Assign personnel
                        </Link>
                      ) : null}
                      <Link
                        href={item.href}
                        onClick={() => {
                          setOpen(false);
                          void markRead([item.id]);
                        }}
                        className="text-[var(--portal-accent)] hover:underline"
                      >
                        Open project
                      </Link>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
};
