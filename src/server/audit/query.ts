/**
 * Read-only audit-log queries for the audit history UI. Resolves actor ids to
 * names so no raw ids are shown.
 */

import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";

export interface AuditRow {
  id: string;
  action: string;
  actorName: string;
  targetType: string | null;
  createdAt: Date;
}

export async function listAuditEvents(
  actor: ActorContext,
  limit = 100,
): Promise<AuditRow[]> {
  authorize(actor, PERMISSIONS.COMPANY_VIEW_ALL);
  const db = forTenant(actor.tenantId!);
  const events = await db.auditEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  const actorIds = [...new Set(events.map((e) => e.actorId).filter((x): x is string => !!x))];
  const users = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } })
    : [];
  const nameById = new Map(users.map((u) => [u.id, u.fullName]));

  return events.map((e) => ({
    id: e.id,
    action: e.action,
    actorName: e.actorId ? (nameById.get(e.actorId) ?? "System") : "System",
    targetType: e.targetType,
    createdAt: e.createdAt,
  }));
}
