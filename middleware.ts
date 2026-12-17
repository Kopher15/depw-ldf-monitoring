import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/tracking/:path*",
    "/procurement/:path*",
    "/api/notifications",
    "/personnel/:path*",
    "/access/:path*",
    "/api/me",
  ],
};
