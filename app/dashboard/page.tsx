import { DashboardClient } from "@/components/dashboard-client";
import { countProjectsInDb } from "@/lib/data/db-load";
import { getPersonnel, getProjects } from "@/lib/data/projects";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [projects, personnel, dbCount] = await Promise.all([
    getProjects(),
    getPersonnel(),
    countProjectsInDb(),
  ]);

  return (
    <DashboardClient
      initialProjects={projects}
      initialPersonnel={personnel}
      dataSource={dbCount > 0 ? "neon" : "seed"}
    />
  );
}
