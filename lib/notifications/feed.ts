import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { notifications, projects } from "@/lib/db/schema";
import { getProjects } from "@/lib/data/projects";
import { projectLink } from "@/lib/notifications/notify";
import { isUnassigned } from "@/lib/process/assignment";

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  /** True only while the project still has no estimator. */
  needsAssignment: boolean;
  href: string;
  assignHref: string | null;
  emailError: string | null;
};

export type NotificationFeed = {
  unassignedCount: number;
  unreadCount: number;
  items: NotificationItem[];
};

/** Alerts for one supervisor; recipient null (preview mode) shows every alert. */
export const getNotificationFeed = async (
  recipientEmail: string | null,
): Promise<NotificationFeed> => {
  const allProjects = await getProjects();
  const unassignedCount = allProjects.filter(isUnassigned).length;

  const db = getDb();
  if (!db) return { unassignedCount, unreadCount: 0, items: [] };

  const mine = recipientEmail
    ? eq(notifications.recipientEmail, recipientEmail)
    : undefined;

  const [rows, [unread]] = await Promise.all([
    db
      .select({
        n: notifications,
        publicId: projects.publicId,
        powePreparerId: projects.powePreparerId,
        endorsedToBacAt: projects.endorsedToBacAt,
        holdReason: projects.holdReason,
      })
      .from(notifications)
      .innerJoin(projects, eq(notifications.projectId, projects.id))
      .where(mine)
      .orderBy(desc(notifications.createdAt))
      .limit(30),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(mine, isNull(notifications.readAt))),
  ]);

  const items = rows.map(({ n, publicId, powePreparerId, endorsedToBacAt, holdReason }) => {
    const endorsed = Boolean(endorsedToBacAt);
    const stillUnassigned =
      n.needsAssignment &&
      isUnassigned({ isEndorsed: endorsed, powePreparerId, holdReason });
    return {
      id: n.id,
      title: n.title,
      body: n.body,
      createdAt: n.createdAt.toISOString(),
      read: Boolean(n.readAt),
      needsAssignment: stillUnassigned,
      href: projectLink(publicId, endorsed ? "procurement" : "planning"),
      assignHref: stillUnassigned ? projectLink(publicId, "planning", true) : null,
      emailError: n.emailError,
    };
  });

  return { unassignedCount, unreadCount: unread?.count ?? 0, items };
};
