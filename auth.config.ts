import type { NextAuthConfig } from "next-auth";
import { isAuthConfigured } from "@/lib/env";

/**
 * Edge-safe Auth.js config for middleware.
 * Keep Node-only imports (DB, fs) out of this file.
 */
export const authConfig = {
  providers: [],
  pages: {
    signIn: "/signin",
  },
  session: {
    strategy: "jwt",
  },
  trustHost: true,
  secret:
    process.env.AUTH_SECRET ??
    (process.env.NODE_ENV === "development"
      ? "dev-only-secret-replace-in-production"
      : undefined),
  callbacks: {
    authorized({ auth: session }) {
      if (!isAuthConfigured()) return true;
      return !!session?.user;
    },
  },
} satisfies NextAuthConfig;
