/**
 * Live compliance dashboard aggregation: inspections due/overdue, outstanding
 * defects, RAMS and toolbox talks outstanding, workers who haven't signed,
 * expiring qualifications, and scaffold status counts.
 */

import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";

export async function complianceDashboard(actor: ActorContext) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const now = new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const soon = new Date(today.getTime() + 3 * 86400_000);
  const qualCutoff = new Date(now.getTime() + 60 * 86400_000);

  const [
    inspectionsDue,
    inspectionsOverdue,
    openDefects,
    criticalDefects,
    ramsOutstanding,
    approvedRams,
    activeJobs,
    jobsWithBriefing,
    expiringQuals,
    scaffoldGroups,
  ] = await Promise.all([
    db.inspection.count({ where: { status: "SCHEDULED", scheduledFor: { gte: today, lte: soon } } }),
    db.inspection.count({ where: { status: "SCHEDULED", scheduledFor: { lt: today } } }),
    db.defect.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    db.defect.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] }, severity: "CRITICAL" } }),
    db.ramsDocument.count({ where: { status: { not: "APPROVED" } } }),
    db.ramsDocument.findMany({
      where: { status: "APPROVED" },
      include: { job: { select: { _count: { select: { assignments: true } } } }, versions: { select: { id: true, version: true } } },
    }),
    db.job.findMany({
      where: { status: { in: ["SCHEDULED", "IN_PROGRESS", "ON_HIRE"] } },
      select: { id: true, _count: { select: { briefings: true } } },
    }),
    Promise.resolve(null),
    db.qualification.count({ where: { expiresAt: { not: null, lte: qualCutoff } } }),
    db.scaffold.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  // Workers who haven't signed an approved RAMS (crew count vs ack signatures).
  let workersUnsigned = 0;
  for (const doc of approvedRams) {
    const current = doc.versions.find((v) => v.version === (doc.versions.length ? Math.max(...doc.versions.map((x) => x.version)) : 1));
    const crew = doc.job._count.assignments;
    if (!current || crew === 0) continue;
    const acks = await db.signature.count({
      where: { entityType: "RAMS_VERSION", entityId: current.id, kind: "ACKNOWLEDGEMENT" },
    });
    if (acks < crew) workersUnsigned += crew - acks;
  }

  const toolboxTalksOutstanding = activeJobs.filter((j) => j._count.briefings === 0).length;

  const scaffoldStatus = scaffoldGroups.map((g) => ({ status: g.status, count: g._count._all }));

  return {
    inspectionsDue,
    inspectionsOverdue,
    outstandingDefects: openDefects,
    criticalDefects,
    ramsOutstanding,
    toolboxTalksOutstanding,
    workersUnsigned,
    expiringQualifications: expiringQuals,
    weatherAlerts: 0, // Live weather integration arrives with Phase 9 integrations.
    scaffoldStatus,
  };
}
