import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/auth/require-feature";
import { isAuthConfigured } from "@/lib/env";
import { getNotificationFeed } from "@/lib/notifications/feed";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireFeature("notifications", "Supervisors only.");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: 403 });
  }
  try {
    const feed = await getNotificationFeed(isAuthConfigured() ? gate.email : null);
    return NextResponse.json(feed);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load alerts." },
      { status: 500 },
    );
  }
}
