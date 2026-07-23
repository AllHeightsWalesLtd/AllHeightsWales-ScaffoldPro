/**
 * Digital signatures — shared across RAMS acknowledgement/approval, toolbox
 * talks, handovers, and inspections. Polymorphic (entityType + entityId).
 */

import { z } from "zod";
import { SignatureKind, type Prisma } from "@prisma/client";
import { forTenant } from "@/server/db/client";
import { recordAudit } from "@/server/audit/log";

export type SafetyEntityType =
  | "RAMS_VERSION"
  | "BRIEFING"
  | "HANDOVER"
  | "INSPECTION";

type Client = ReturnType<typeof forTenant> | Prisma.TransactionClient;

export const signatureInputSchema = z.object({
  signerName: z.string().trim().min(1, "A signature name is required"),
  signatureData: z.string().min(1, "A signature is required"),
  role: z.string().optional(),
  employeeId: z.string().optional(),
  userId: z.string().optional(),
  ipAddress: z.string().optional(),
});
export type SignatureInput = z.infer<typeof signatureInputSchema>;

export async function addSignature(
  client: Client,
  params: {
    tenantId: string;
    entityType: SafetyEntityType;
    entityId: string;
    kind: SignatureKind;
    input: SignatureInput;
  },
) {
  const parsed = signatureInputSchema.parse(params.input);
  const created = await (client as Prisma.TransactionClient).signature.create({
    data: {
      tenantId: params.tenantId,
      entityType: params.entityType,
      entityId: params.entityId,
      kind: params.kind,
      signerName: parsed.signerName,
      role: parsed.role ?? null,
      employeeId: parsed.employeeId ?? null,
      userId: parsed.userId ?? null,
      signatureData: parsed.signatureData,
      ipAddress: parsed.ipAddress ?? null,
    },
  });
  await recordAudit({
    action: "signature.captured",
    tenantId: params.tenantId,
    actorId: parsed.userId ?? null,
    targetType: params.entityType,
    targetId: params.entityId,
    metadata: { kind: params.kind, signer: parsed.signerName },
  });
  return created;
}

export async function listSignatures(
  tenantId: string,
  entityType: SafetyEntityType,
  entityId: string,
) {
  const db = forTenant(tenantId);
  return db.signature.findMany({
    where: { entityType, entityId },
    orderBy: { signedAt: "asc" },
  });
}
