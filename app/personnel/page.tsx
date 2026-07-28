import { AppShell } from "@/components/app-shell";
import { PersonnelPanel } from "@/components/personnel-panel";
import { getAllPersonnel } from "@/lib/data/projects";

export default async function PersonnelPage() {
  const personnel = await getAllPersonnel();

  return (
    <AppShell active="personnel">
      <PersonnelPanel personnel={personnel} />
    </AppShell>
  );
}
