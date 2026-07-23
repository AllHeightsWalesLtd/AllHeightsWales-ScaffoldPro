/**
 * Session management.
 *
 * A session is a signed JWT stored in an httpOnly cookie, backed by a Session
 * row so it can be revoked and scoped to a tenant. This is a lightweight,
 * fully testable, Auth.js-compatible session layer: OAuth/SSO providers can be
 * layered on later without changing the ActorContext contract.
 */

import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/server/db/client";

const SESSION_COOKIE = "scaffoldos_session";

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    throw new Error("AUTH_SECRET is not set or too short");
  }
  return new TextEncoder().encode(s);
}

function ttlSeconds(): number {
  const v = Number(process.env.AUTH_SESSION_TTL_SECONDS);
  return Number.isFinite(v) && v > 0 ? v : 2_592_000; // 30 days
}

/** Hash the raw token for storage (never store the raw token). */
function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export interface SessionTokenPayload {
  sub: string; // userId
  sid: string; // session id
  tid: string | null; // active tenant id
}

/**
 * Create a session row + signed token for a user acting within a tenant.
 * Returns the raw token to place in the cookie.
 */
export async function createSession(params: {
  userId: string;
  activeTenantId: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<{ token: string; expiresAt: Date }> {
  const raw = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + ttlSeconds() * 1000);

  const session = await prisma.session.create({
    data: {
      userId: params.userId,
      activeTenantId: params.activeTenantId,
      tokenHash: hashToken(raw),
      userAgent: params.userAgent ?? null,
      ipAddress: params.ipAddress ?? null,
      expiresAt,
    },
  });

  const token = await new SignJWT({
    sub: params.userId,
    sid: session.id,
    tid: params.activeTenantId,
  } satisfies SessionTokenPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(secret());

  // Store the signed token's hash so we can validate + revoke it.
  await prisma.session.update({
    where: { id: session.id },
    data: { tokenHash: hashToken(token) },
  });

  return { token, expiresAt };
}

export interface ResolvedSession {
  sessionId: string;
  userId: string;
  activeTenantId: string | null;
}

/**
 * Validate a raw session token: verify the signature, confirm the backing row
 * exists and is unexpired. Returns null if invalid/expired/revoked.
 */
export async function resolveSession(
  token: string | undefined | null,
): Promise<ResolvedSession | null> {
  if (!token) return null;

  let payload: SessionTokenPayload;
  try {
    const verified = await jwtVerify(token, secret());
    payload = verified.payload as unknown as SessionTokenPayload;
  } catch {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
  });
  if (!session) return null;
  if (session.tokenHash !== hashToken(token)) return null;
  if (session.expiresAt.getTime() < Date.now()) return null;

  return {
    sessionId: session.id,
    userId: session.userId,
    activeTenantId: session.activeTenantId,
  };
}

/** Revoke a session by id (logout). */
export async function revokeSession(sessionId: string): Promise<void> {
  await prisma.session
    .delete({ where: { id: sessionId } })
    .catch(() => undefined);
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;
export const sessionMaxAgeSeconds = ttlSeconds;
