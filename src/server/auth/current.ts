/**
 * Request-scoped helpers for the current user. These read the session cookie
 * via next/headers and are the entry point used by server components, route
 * handlers, and server actions.
 */

import { cookies } from "next/headers";
import { forTenant } from "@/server/db/client";
import { resolveActor, type ActorProfile } from "./actor";
import {
  SESSION_COOKIE_NAME,
  resolveSession,
  sessionMaxAgeSeconds,
} from "./session";

/** Resolve the current actor from the request's session cookie, or null. */
export async function getCurrentActor(): Promise<ActorProfile | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE_NAME)?.value;
  const session = await resolveSession(token);
  if (!session) return null;
  return resolveActor(session);
}

/** Like getCurrentActor but throws when unauthenticated. */
export async function requireActor(): Promise<ActorProfile> {
  const actor = await getCurrentActor();
  if (!actor) throw new Error("Not authenticated");
  return actor;
}

/**
 * A tenant-scoped Prisma client for the current actor. Throws if the actor has
 * no active tenant (e.g. a platform admin who has not selected one).
 */
export async function requireTenantDb() {
  const actor = await requireActor();
  if (!actor.tenantId) {
    throw new Error("No active tenant selected");
  }
  return { actor, db: forTenant(actor.tenantId) };
}

/** Set the session cookie (httpOnly, secure in production). */
export async function setSessionCookie(token: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionMaxAgeSeconds(),
  });
}

/** Clear the session cookie (logout). */
export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE_NAME);
}
