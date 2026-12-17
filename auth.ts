import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { authConfig } from "@/auth.config";
import type { AppRole } from "@/lib/auth/access";
import { getBootstrapRole } from "@/lib/auth/bootstrap";
import {
  ensureAllowlistRole,
  findActiveAllowlistByEmail,
  syncAllowlistDisplayName,
} from "@/lib/data/allowlist";
import { isAuthConfigured, isDatabaseConfigured } from "@/lib/env";

const providers = [];

if (isAuthConfigured()) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user }) {
      if (!isAuthConfigured()) return true;

      const email = user.email?.trim().toLowerCase();
      if (!email) return "/signin?error=AccessDenied";

      const bootstrapRole = getBootstrapRole(email);

      if (isDatabaseConfigured()) {
        if (bootstrapRole === "supervisor" || bootstrapRole === "secretary") {
          await ensureAllowlistRole(email, bootstrapRole);
        }
        const entry = await findActiveAllowlistByEmail(email);
        if (!entry && !bootstrapRole) return "/signin?error=AccessDenied";
        if (!entry && bootstrapRole === "division_head") {
          // Viewer bootstrap is env-only until Access CRUD persists to Neon.
          await syncAllowlistDisplayName(email, user.name);
          return true;
        }
        if (!entry) return "/signin?error=AccessDenied";
        await syncAllowlistDisplayName(email, user.name);
        return true;
      }

      // No DB yet: bootstrap secretaries and viewers may sign in.
      if (bootstrapRole) return true;
      return "/signin?error=AccessDenied";
    },
    async jwt({ token, user }) {
      if (!user?.email) return token;
      const email = user.email.trim().toLowerCase();

      const bootstrapRole = getBootstrapRole(email);
      if (bootstrapRole) {
        token.role = bootstrapRole;
      }

      if (isDatabaseConfigured()) {
        const entry = await findActiveAllowlistByEmail(email);
        if (entry) {
          token.role = entry.role;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.role) {
        session.user.role = token.role as AppRole;
      }
      return session;
    },
  },
});
