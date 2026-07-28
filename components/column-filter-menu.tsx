"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownAZ, ArrowUpAZ, Filter } from "lucide-react";
import { cn } from "@/lib/utils";

export type ColumnFilterState = {
  selected: Set<string> | null; // null = all selected
};

type ColumnFilterMenuProps = {
  label: string;
  values: string[];
  filter: ColumnFilterState;
  sortDir: "asc" | "desc" | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSort: (dir: "asc" | "desc") => void;
  onApplyFilter: (selected: Set<string> | null) => void;
  stickyLeft?: string;
  stickyWidth?: number;
  className?: string;
  compact?: boolean;
};

export const ColumnFilterMenu = ({
  label,
  values,
  filter,
  sortDir,
  isOpen,
  onOpenChange,
  onSort,
  onApplyFilter,
  stickyLeft,
  stickyWidth,
  className,
  compact,
}: ColumnFilterMenuProps) => {
  const rootRef = useRef<HTMLTableCellElement>(null);
  const [draft, setDraft] = useState<Set<string>>(new Set(values));
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setDraft(
      filter.selected ? new Set(filter.selected) : new Set(values),
    );
    setQuery("");
  }, [isOpen, filter.selected, values]);

  useEffect(() => {
    if (!isOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onOpenChange]);

  const visibleValues = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return values;
    return values.filter((v) => v.toLowerCase().includes(q));
  }, [values, query]);

  const allSelected =
    values.length > 0 && values.every((v) => draft.has(v));
  const hasActiveFilter =
    filter.selected !== null && filter.selected.size < values.length;

  const toggleValue = (value: string) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  return (
    <th
      ref={rootRef}
      className={cn(
        "relative sticky top-0 z-30 border-b border-[var(--portal-line)] bg-[var(--portal-soft)] px-2 py-2 text-left align-middle font-medium",
        stickyLeft !== undefined && "z-50 border-r",
        className,
      )}
      style={{
        ...(stickyLeft !== undefined ? { left: stickyLeft } : {}),
        ...(stickyWidth !== undefined
          ? {
              width: stickyWidth,
              minWidth: stickyWidth,
              maxWidth: stickyWidth,
            }
          : {}),
      }}
    >
      <button
        type="button"
        onClick={() => onOpenChange(!isOpen)}
        className={cn(
          "flex w-full items-center gap-1 rounded px-1 py-0.5 text-left hover:bg-white/70",
          hasActiveFilter || sortDir ? "text-[var(--portal-ink)]" : "",
        )}
      >
        <span
          className={cn(
            "min-w-0 flex-1",
            compact ? "text-[10px] leading-tight" : "text-[12px]",
          )}
        >
          {label}
        </span>
        <Filter
          className={cn(
            "size-3.5 shrink-0",
            hasActiveFilter || sortDir
              ? "text-[var(--portal-ink)]"
              : "text-[var(--portal-muted)]",
          )}
        />
      </button>

      {isOpen ? (
        <div className="absolute z-50 mt-1 w-56 rounded-md border border-[var(--portal-line)] bg-white p-2 text-left shadow-lg">
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-[var(--portal-soft)]"
            onClick={() => {
              onSort("asc");
              onOpenChange(false);
            }}
          >
            <ArrowDownAZ className="size-3.5" />
            Sort A → Z
            {sortDir === "asc" ? (
              <span className="ml-auto text-[10px] text-[var(--portal-muted)]">
                active
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-[var(--portal-soft)]"
            onClick={() => {
              onSort("desc");
              onOpenChange(false);
            }}
          >
            <ArrowUpAZ className="size-3.5" />
            Sort Z → A
            {sortDir === "desc" ? (
              <span className="ml-auto text-[10px] text-[var(--portal-muted)]">
                active
              </span>
            ) : null}
          </button>

          <div className="my-2 border-t border-[var(--portal-line)]" />

          <p className="px-1 pb-1 text-[10px] tracking-wide text-[var(--portal-muted)] uppercase">
            Filter by values
          </p>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search values…"
            className="mb-2 w-full rounded border border-[var(--portal-line)] px-2 py-1 text-xs outline-none focus:border-[var(--portal-ink)]"
          />
          <div className="mb-2 flex gap-2 px-1 text-[11px]">
            <button
              type="button"
              className="text-[var(--portal-ink)] underline-offset-2 hover:underline"
              onClick={() => setDraft(new Set(values))}
            >
              Select all
            </button>
            <button
              type="button"
              className="text-[var(--portal-ink)] underline-offset-2 hover:underline"
              onClick={() => setDraft(new Set())}
            >
              Clear
            </button>
          </div>
          <div className="mb-2 max-h-40 overflow-y-auto rounded border border-[var(--portal-line)]">
            {visibleValues.length === 0 ? (
              <p className="px-2 py-3 text-xs text-[var(--portal-muted)]">
                No values
              </p>
            ) : (
              visibleValues.map((value) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs hover:bg-[var(--portal-soft)]"
                >
                  <input
                    type="checkbox"
                    checked={draft.has(value)}
                    onChange={() => toggleValue(value)}
                  />
                  <span className="truncate" title={value}>
                    {value}
                  </span>
                </label>
              ))
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded px-2 py-1 text-xs text-[var(--portal-muted)] hover:bg-[var(--portal-soft)]"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="rounded bg-[var(--portal-ink)] px-2.5 py-1 text-xs text-white disabled:opacity-40"
              disabled={draft.size === 0 && values.length > 0}
              onClick={() => {
                onApplyFilter(allSelected ? null : new Set(draft));
                onOpenChange(false);
              }}
            >
              OK
            </button>
          </div>
        </div>
      ) : null}
    </th>
  );
};
