import type { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { withSessionCookies } from "@/lib/auth/session-cookie";

export const GET = async (req: NextRequest) =>
  withSessionCookies(await handlers.GET(req));

export const POST = async (req: NextRequest) =>
  withSessionCookies(await handlers.POST(req));
