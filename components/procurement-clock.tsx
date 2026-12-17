import { shortDate } from "@/lib/format";
import type { ProcurementCell } from "@/lib/process/procurement";

type ProcurementClockProps = {
  cell: ProcurementCell;
  compact?: boolean;
};

/** Status, completed date, and statutory due / overdue for one procurement stage. */
export const ProcurementClock = ({ cell, compact = false }: ProcurementClockProps) => {
  const small = compact ? "text-[10px]" : "text-[11px]";

  if (cell.state === "na") {
    return <span className={`${small} text-[var(--portal-muted)]`}>N/A</span>;
  }

  if (cell.state === "done") {
    return (
      <div>
        <div className="text-xs font-medium text-emerald-700">Done</div>
        <div className={`${small} text-[var(--portal-muted)]`}>
          {shortDate(cell.completedAt)}
        </div>
        {cell.lateBy ? (
          <div className={`${small} font-medium text-red-600`}>
            {cell.lateBy}d past limit
          </div>
        ) : null}
        {cell.warning ? (
          <div className={`${small} font-medium text-amber-700`} title={cell.warning}>
            {compact ? "Gap too short" : cell.warning}
          </div>
        ) : null}
      </div>
    );
  }

  if (cell.state === "current") {
    const overdue = cell.daysLeft != null && cell.daysLeft < 0;
    return (
      <div>
        <div className="text-xs font-medium text-[var(--portal-accent)]">Current</div>
        {cell.dueAt ? (
          <>
            <div className={`${small} text-[var(--portal-muted)]`}>
              Due {shortDate(cell.dueAt)}
            </div>
            <div
              className={`${small} font-medium ${overdue ? "text-red-600" : "text-[var(--portal-ink)]"}`}
            >
              {overdue
                ? `${Math.abs(cell.daysLeft ?? 0)}d overdue`
                : `${cell.daysLeft}d left`}
            </div>
          </>
        ) : (
          <div className={`${small} text-[var(--portal-muted)]`}>No statutory limit</div>
        )}
        {cell.earliestAt ? (
          <div className={`${small} text-[var(--portal-muted)]`}>
            Not before {shortDate(cell.earliestAt)}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <span className="text-xs text-[var(--portal-muted)]">—</span>
      {!compact && cell.maxDays != null ? (
        <div className={`${small} text-[var(--portal-muted)]`}>{cell.maxDays}d limit</div>
      ) : null}
    </div>
  );
};
