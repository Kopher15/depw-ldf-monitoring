import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccessPanel } from "@/components/access-panel";
import { AccessGate } from "@/components/access-gate";
import { AppShell } from "@/components/app-shell";
import { canUse } from "@/lib/auth/access";
import { getAllowlist } from "@/lib/data/projects";
import { isAuthConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AccessPage() {
  if (isAuthConfigured()) {
    const session = await auth();
    if (!canUse(session?.user?.role, "manage_access")) {
      redirect("/tracking");
    }
  }

  const allowlist = await getAllowlist();

  return (
    <AppShell active="access">
      <AccessGate>
        <AccessPanel allowlist={allowlist} />
      </AccessGate>
    </AppShell>
  );
}
