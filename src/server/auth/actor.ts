/**
 * Resolve an ActorContext (security context) from a validated session.
 * This is the bridge between "who is logged in" and "what may they do".
 */

import { prisma } from "@/server/db/client";
import { type RoleKey, isRoleKey } from "@/server/rbac/roles";
import type { ActorContext } from "@/server/rbac/authorize";
import type { ResolvedSession } from "./session";

export interface ActorProfile extends ActorContext {
  email: string;
  fullName: string;
  tenantName: string | null;
}

/**
 * Build the actor's security context for their active tenant. Roles are read
 * from the membership linking the user to the active tenant.
 */
export async function resolveActor(
  session: ResolvedSession,
): Promise<ActorProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
  });
  if (!user) return null;

  let roles: RoleKey[] = [];
  let tenantName: string | null = null;

  if (session.activeTenantId) {
    const membership = await prisma.membership.findUnique({
      where: {
        tenantId_userId: {
          tenantId: session.activeTenantId,
          userId: user.id,
        },
      },
      include: { roles: true, tenant: true },
    });

    if (membership && membership.status === "ACTIVE") {
      roles = membership.roles
        .map((r) => r.roleKey)
        .filter((k): k is RoleKey => isRoleKey(k));
      tenantName = membership.tenant.name;
    } else if (!user.isPlatformAdmin) {
      // No valid membership and not a platform admin → no access to this tenant.
      return null;
    }
  }

  return {
    userId: user.id,
    tenantId: session.activeTenantId,
    roles,
    isPlatformAdmin: user.isPlatformAdmin,
    email: user.email,
    fullName: user.fullName,
    tenantName,
  };
}
