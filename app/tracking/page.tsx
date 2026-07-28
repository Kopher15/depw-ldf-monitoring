import { AppShell } from "@/components/app-shell";
import { TrackingGrid } from "@/components/tracking-grid";
import {
  getAllPersonnel,
  getAvailableYears,
  getProjects,
} from "@/lib/data/projects";

export default async function TrackingPage() {
  const [projects, years, personnel] = await Promise.all([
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
      />
    </AppShell>
  );
}
