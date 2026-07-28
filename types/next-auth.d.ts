import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      role?: "secretary" | "division_head";
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "secretary" | "division_head";
  }
}
