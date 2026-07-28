import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { authConfig } from "@/auth.config";
import { isBootstrapSecretaryEmail } from "@/lib/auth/bootstrap";
import {
  ensureSecretaryAllowlist,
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

      const bootstrap = isBootstrapSecretaryEmail(email);

      if (isDatabaseConfigured()) {
        if (bootstrap) {
          await ensureSecretaryAllowlist(email);
        }
        const entry = await findActiveAllowlistByEmail(email);
        if (!entry) return "/signin?error=AccessDenied";
        await syncAllowlistDisplayName(email, user.name);
        return true;
      }

      // No DB yet: only bootstrap secretaries may sign in.
      if (bootstrap) return true;
      return "/signin?error=AccessDenied";
    },
    async jwt({ token, user }) {
      if (!user?.email) return token;
      const email = user.email.trim().toLowerCase();

      if (isBootstrapSecretaryEmail(email)) {
        token.role = "secretary";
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
        session.user.role = token.role as "secretary" | "division_head";
      }
      return session;
    },
  },
});
