/**
 * Authorisation gate. A single place that answers: "can this actor perform
 * this action?" Every API route and server action should funnel through here.
 */

import {
  type Permission,
  type RoleKey,
  ROLE_PERMISSIONS,
  isRoleKey,
} from "./roles";

/** The resolved security context for a request. */
export interface ActorContext {
  userId: string;
  /** The tenant the actor is currently acting within (null for platform-only). */
  tenantId: string | null;
  /** Role keys the actor holds within the active tenant. */
  roles: RoleKey[];
  isPlatformAdmin: boolean;
}

/** Compute the full set of permissions an actor holds in the active tenant. */
export function permissionsFor(actor: ActorContext): Set<Permission> {
  const perms = new Set<Permission>();
  for (const role of actor.roles) {
    if (!isRoleKey(role)) continue;
    for (const p of ROLE_PERMISSIONS[role]) perms.add(p);
  }
  return perms;
}

/** True if the actor holds the given permission. */
export function hasPermission(
  actor: ActorContext,
  permission: Permission,
): boolean {
  // Platform admins bypass tenant permission checks entirely.
  if (actor.isPlatformAdmin) return true;
  return permissionsFor(actor).has(permission);
}

/** True if the actor holds every one of the given permissions. */
export function hasAllPermissions(
  actor: ActorContext,
  permissions: Permission[],
): boolean {
  return permissions.every((p) => hasPermission(actor, p));
}

/** True if the actor holds at least one of the given permissions. */
export function hasAnyPermission(
  actor: ActorContext,
  permissions: Permission[],
): boolean {
  return permissions.some((p) => hasPermission(actor, p));
}

/** Error thrown when authorisation fails. */
export class AuthorizationError extends Error {
  readonly permission: Permission;
  constructor(permission: Permission) {
    super(`Not authorised: missing permission "${permission}"`);
    this.name = "AuthorizationError";
    this.permission = permission;
  }
}

/**
 * Assert the actor holds the permission or throw. Use at the top of any
 * state-changing or sensitive-read operation.
 */
export function authorize(actor: ActorContext, permission: Permission): void {
  if (!hasPermission(actor, permission)) {
    throw new AuthorizationError(permission);
  }
}
