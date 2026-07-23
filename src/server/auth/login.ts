/**
 * Login service. Verifies credentials, selects a default active tenant, opens
 * a session, and writes an audit event. UI/route code calls `login` and then
 * sets the returned token as an httpOnly cookie.
 */

import { prisma } from "@/server/db/client";
import { recordAudit } from "@/server/audit/log";
import { verifyPassword } from "./password";
import { createSession } from "./session";

export class LoginError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "LoginError";
  }
}

export interface LoginResult {
  token: string;
  expiresAt: Date;
  userId: string;
  activeTenantId: string | null;
}

/**
 * Authenticate a user by email + password. On success returns a session token.
 * The active tenant defaults to the user's first active membership (multi-tenant
 * switching is a later enhancement).
 */
export async function login(params: {
  email: string;
  password: string;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<LoginResult> {
  const email = params.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      memberships: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  });

  // Verify against a real or dummy hash to reduce timing side-channels.
  const hash =
    user?.passwordHash ??
    "$2a$12$0000000000000000000000000000000000000000000000000000";
  const ok = await verifyPassword(params.password, hash);

  if (!user || !ok) {
    await recordAudit({
      action: "auth.login.failed",
      metadata: { email },
      ipAddress: params.ipAddress ?? null,
    });
    throw new LoginError();
  }

  const activeTenantId =
    user.memberships[0]?.tenantId ??
    (user.isPlatformAdmin ? null : null);

  const { token, expiresAt } = await createSession({
    userId: user.id,
    activeTenantId,
    userAgent: params.userAgent ?? null,
    ipAddress: params.ipAddress ?? null,
  });

  await recordAudit({
    action: "auth.login.success",
    tenantId: activeTenantId,
    actorId: user.id,
    ipAddress: params.ipAddress ?? null,
  });

  return { token, expiresAt, userId: user.id, activeTenantId };
}
