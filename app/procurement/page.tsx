import { AppShell } from "@/components/app-shell";
import { ProcurementGrid } from "@/components/procurement-grid";
import { getProjects } from "@/lib/data/projects";

export const dynamic = "force-dynamic";

type ProcurementPageProps = {
  searchParams: Promise<{ project?: string }>;
};

export default async function ProcurementPage({ searchParams }: ProcurementPageProps) {
  const [params, projects] = await Promise.all([searchParams, getProjects()]);

  return (
    <AppShell active="procurement">
      <ProcurementGrid
        projects={projects.filter((p) => p.isEndorsed)}
        focusPublicId={params.project}
      />
    </AppShell>
  );
}
