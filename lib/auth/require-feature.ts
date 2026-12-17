import { auth } from "@/auth";
import { canUse, type AppRole, type Feature } from "@/lib/auth/access";
import { isAuthConfigured } from "@/lib/env";

export type FeatureGate =
  | {
      ok: true;
      role: AppRole;
      userId: string | null;
      email: string | null;
    }
  | { ok: false; error: string };

/** Server-side role check for actions and route handlers. Preview mode (no auth env) acts as supervisor. */
export const requireFeature = async (
  feature: Feature,
  error = "Not authorized.",
): Promise<FeatureGate> => {
  if (!isAuthConfigured()) {
    return {
      ok: true,
      role: "supervisor",
      userId: "preview@local",
      email: "preview@local",
    };
  }

  const session = await auth();
  const role = session?.user?.role;
  if (!session?.user || !canUse(role, feature)) {
    return { ok: false, error };
  }
  const email = session.user.email?.trim().toLowerCase() ?? null;
  return {
    ok: true,
    role: role as AppRole,
    userId: session.user.id ?? email,
    email,
  };
};
