/**
 * Append-only audit logging. Every state-changing or security-relevant action
 * should call `recordAudit`. Writes go through the unscoped client because
 * audit rows may be tenant-null (platform actions) and must never fail the
 * primary operation silently — but we still stamp tenantId when known.
 */

import { prisma } from "@/server/db/client";
import type { Prisma } from "@prisma/client";

export interface AuditInput {
  action: string;
  tenantId?: string | null;
  actorId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

/**
 * Record an audit event. Failures are swallowed (logged) so that audit
 * logging can never break a user-facing action, but successful writes are the
 * norm and are relied upon by the compliance dashboard.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditEvent.create({
      data: {
        action: input.action,
        tenantId: input.tenantId ?? null,
        actorId: input.actorId ?? null,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata: input.metadata,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (err) {
    // Never throw from the audit path.
    console.error("[audit] failed to record event", input.action, err);
  }
}
