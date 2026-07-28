import { AppShell } from "@/components/app-shell";
import { TrackingGrid } from "@/components/tracking-grid";
import {
  getAllPersonnel,
  getAvailableYears,
  getProjects,
} from "@/lib/data/projects";

export const dynamic = "force-dynamic";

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
