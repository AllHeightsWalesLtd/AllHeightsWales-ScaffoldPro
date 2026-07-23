/**
 * Job timeline events. Every significant job action appends one, so a job's
 * history reads as a single chronological story (distinct from the tenant-wide
 * audit log). Accepts a scoped client or a transaction client.
 */

import type { Prisma } from "@prisma/client";
import type { TenantClient } from "@/server/db/client";

type Client = TenantClient | Prisma.TransactionClient;

export interface TimelineInput {
  tenantId: string;
  jobId: string;
  type: string;
  message: string;
  actorUserId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export async function addTimelineEvent(
  client: Client,
  input: TimelineInput,
): Promise<void> {
  // Cast to a single concrete delegate type: both the tenant-scoped client and
  // the transaction client are structurally compatible at runtime, but the
  // union of their heavily-generic `create` signatures overwhelms the checker.
  await (client as Prisma.TransactionClient).jobTimelineEvent.create({
    data: {
      tenantId: input.tenantId,
      jobId: input.jobId,
      type: input.type,
      message: input.message,
      actorUserId: input.actorUserId ?? null,
      metadata: input.metadata,
    },
  });
}
