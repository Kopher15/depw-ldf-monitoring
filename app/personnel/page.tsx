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
