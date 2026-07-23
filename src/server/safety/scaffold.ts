/**
 * Scaffold Digital Twin — the permanent record of an erected scaffold. Every
 * inspection, defect, photo and timeline event is discoverable from here.
 * Also owns QR-token generation and the compliance computation.
 */

import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { ScaffoldStatus, type Prisma } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";

export function newQrToken(): string {
  return randomBytes(18).toString("base64url");
}

/** Render the scaffold's QR code (encoding the public URL) as an SVG string. */
export async function qrSvg(publicUrl: string): Promise<string> {
  return QRCode.toString(publicUrl, { type: "svg", margin: 1, width: 220 });
}

export interface Compliance {
  compliant: boolean;
  reasons: string[];
}

/** Start of today (local). Inspections use a daily cadence, so "overdue" means
 * the scheduled date is before today — not merely a few seconds past. */
export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Compute compliance from open defects and overdue inspections. */
export function computeCompliance(input: {
  status: ScaffoldStatus;
  defects: { severity: string; status: string }[];
  inspections: { status: string; scheduledFor: Date }[];
}): Compliance {
  const reasons: string[] = [];
  const openSerious = input.defects.filter(
    (d) => (d.status === "OPEN" || d.status === "IN_PROGRESS") && (d.severity === "MAJOR" || d.severity === "CRITICAL"),
  );
  if (openSerious.length > 0) reasons.push(`${openSerious.length} open major/critical defect(s).`);
  const today = startOfToday();
  const overdue = input.inspections.filter((i) => i.status === "SCHEDULED" && i.scheduledFor < today);
  if (overdue.length > 0) reasons.push(`${overdue.length} overdue inspection(s).`);
  if (input.status === "DISMANTLED") reasons.push("Scaffold dismantled.");
  return { compliant: reasons.length === 0, reasons };
}

/** Recompute and persist a scaffold's status from its defects/inspections. */
export async function recomputeScaffoldStatus(
  db: ReturnType<typeof forTenant> | Prisma.TransactionClient,
  scaffoldId: string,
): Promise<void> {
  const client = db as Prisma.TransactionClient;
  const scaffold = await client.scaffold.findUnique({ where: { id: scaffoldId } });
  if (!scaffold || scaffold.status === "DISMANTLED") return;
  const [defects, inspections] = await Promise.all([
    client.defect.findMany({ where: { scaffoldId } }),
    client.inspection.findMany({ where: { scaffoldId } }),
  ]);
  const hasSerious = defects.some(
    (d) => (d.status === "OPEN" || d.status === "IN_PROGRESS") && (d.severity === "MAJOR" || d.severity === "CRITICAL"),
  );
  const today = startOfToday();
  const overdue = inspections.some((i) => i.status === "SCHEDULED" && i.scheduledFor < today);
  const next: ScaffoldStatus = hasSerious
    ? ScaffoldStatus.DEFECTS
    : overdue
      ? ScaffoldStatus.INSPECTION_OVERDUE
      : ScaffoldStatus.ON_HIRE;
  if (next !== scaffold.status) {
    await client.scaffold.update({ where: { id: scaffoldId }, data: { status: next } });
  }
}

export async function getScaffold(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.scaffold.findUnique({
    where: { id },
    include: {
      job: { include: { customer: true, assignments: { include: { employee: true } }, materials: true } },
      handover: true,
      inspections: { orderBy: { scheduledFor: "desc" } },
      defects: { orderBy: { createdAt: "desc" }, include: { actions: true } },
      timeline: { orderBy: { createdAt: "desc" } },
    },
  });
}

/** Public, token-based view — only safe, approved information. */
export async function getScaffoldByToken(token: string) {
  const scaffold = await prisma.scaffold.findUnique({
    where: { qrToken: token },
    include: {
      tenant: { select: { name: true, brandColor: true } },
      inspections: { orderBy: { scheduledFor: "desc" } },
      defects: true,
    },
  });
  if (!scaffold) return null;
  const compliance = computeCompliance({
    status: scaffold.status,
    defects: scaffold.defects,
    inspections: scaffold.inspections,
  });
  const lastInspection = scaffold.inspections.find((i) => i.status === "COMPLETED") ?? null;
  const nextInspection = scaffold.inspections
    .filter((i) => i.status === "SCHEDULED")
    .sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime())[0] ?? null;

  // Only safe/approved fields are exposed publicly.
  return {
    company: scaffold.tenant.name,
    brandColor: scaffold.tenant.brandColor,
    reference: scaffold.reference,
    scaffoldType: scaffold.scaffoldType,
    address: scaffold.address,
    status: scaffold.status,
    erectedAt: scaffold.erectedAt,
    compliant: compliance.compliant,
    lastInspectionAt: lastInspection?.completedAt ?? null,
    nextInspectionDue: nextInspection?.scheduledFor ?? null,
  };
}

export async function listScaffolds(actor: ActorContext) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.scaffold.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      job: { select: { reference: true, customer: { select: { name: true } } } },
      _count: { select: { defects: true, inspections: true } },
    },
  });
}
