import { AccessPanel } from "@/components/access-panel";
import { AppShell } from "@/components/app-shell";
import { getAllowlist } from "@/lib/data/projects";

export default async function AccessPage() {
  const allowlist = await getAllowlist();

  return (
    <AppShell active="access">
      <AccessPanel allowlist={allowlist} />
    </AppShell>
  );
}
