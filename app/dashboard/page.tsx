import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { FeatureGate } from "@/components/role-context";
import { getDashboardMetrics } from "@/lib/data/metrics";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const metrics = await getDashboardMetrics();
  const ongoing = metrics.projectCount - metrics.abcCompleteCount;
  const completionRate = metrics.projectCount
    ? Math.round((metrics.abcCompleteCount / metrics.projectCount) * 100)
    : 0;

  return (
    <AppShell active="dashboard">
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
        <div className="mb-6 space-y-1">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Dashboard
          </h2>
          <p className="text-sm text-[var(--portal-muted)]">
            {metrics.projectCount} Horizontal / Vertical / Other projects
            {metrics.dataSource === "neon" ? " · live from Neon" : null}
          </p>
        </div>

        <section className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Total projects", value: metrics.projectCount },
            { label: "Endorsed to BAC", value: metrics.abcCompleteCount },
            { label: "Ongoing", value: ongoing },
            { label: "Completion rate", value: `${completionRate}%` },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface)] p-4"
            >
              <p className="text-xs tracking-wide text-[var(--portal-muted)] uppercase">
                {card.label}
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight">
                {card.value}
              </p>
            </div>
          ))}
        </section>

        <section className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <FeatureGate feature="unassigned_counter">
            <Link
              href="/tracking?unassigned=1"
              className="rounded-xl border border-amber-300 bg-amber-50 p-4 hover:border-amber-400"
            >
              <p className="text-xs tracking-wide text-amber-800 uppercase">
                Unassigned projects
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-amber-900">
                {metrics.unassignedCount}
              </p>
              <p className="mt-1 text-xs text-amber-800">No estimator yet</p>
            </Link>
          </FeatureGate>
          {[
            { label: "In procurement", value: metrics.inProcurementCount },
            { label: "NTP issued", value: metrics.ntpIssuedCount },
          ].map((card) => (
            <Link
              key={card.label}
              href="/procurement"
              className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface)] p-4 hover:border-[var(--portal-accent)]"
            >
              <p className="text-xs tracking-wide text-[var(--portal-muted)] uppercase">
                {card.label}
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight">
                {card.value}
              </p>
            </Link>
          ))}
        </section>

        <section className="mb-8">
          <h3 className="mb-3 text-sm font-semibold text-[var(--portal-muted)] uppercase">
            Projects endorsed to BAC by LDF year
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {metrics.yearAbc.map((y) => (
              <div
                key={y.year}
                className="rounded-xl border border-[var(--portal-line)] p-4"
              >
                <p className="text-sm text-[var(--portal-muted)]">LDF {y.year}</p>
                <p className="mt-1 text-2xl font-bold">
                  {y.abcComplete}
                  <span className="ml-2 text-sm font-normal text-[var(--portal-muted)]">
                    / {y.total}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold text-[var(--portal-muted)] uppercase">
            Assigned work by personnel
          </h3>
          {metrics.personnelMetrics.length === 0 ? (
            <p className="text-sm text-[var(--portal-muted)]">
              No personnel assignments yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--portal-line)]">
              <table className="min-w-full text-sm">
                <thead className="bg-[var(--portal-soft)] text-left text-xs tracking-wide text-[var(--portal-muted)] uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Personnel</th>
                    <th className="px-4 py-3 font-medium">Assigned</th>
                    <th className="px-4 py-3 font-medium">Pending</th>
                    <th className="px-4 py-3 font-medium" title="Draftsmen: Drafting Done. Estimators: Plans & POWE Done.">
                      Task done
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.personnelMetrics.map((m) => (
                    <tr
                      key={m.id}
                      className="border-t border-[var(--portal-line)]"
                    >
                      <td className="px-4 py-3 font-medium">{m.displayName}</td>
                      <td className="px-4 py-3">{m.assigned}</td>
                      <td className="px-4 py-3">{m.pending}</td>
                      <td className="px-4 py-3">{m.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
