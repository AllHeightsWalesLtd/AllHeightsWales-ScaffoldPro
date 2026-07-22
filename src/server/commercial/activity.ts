/**
 * Notes, tasks, and follow-up reminders — the activity layer shared across CRM
 * entities. Notes and tasks are polymorphic (attached to any EntityType).
 */

import { z } from "zod";
import { EntityType, TaskStatus } from "@prisma/client";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";

// --- Notes ---

export const noteInputSchema = z.object({
  entityType: z.nativeEnum(EntityType),
  entityId: z.string().min(1),
  body: z.string().trim().min(1, "Note cannot be empty"),
});
export type NoteInput = z.infer<typeof noteInputSchema>;

export async function addNote(actor: ActorContext, input: NoteInput) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const parsed = noteInputSchema.parse(input);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const note = await db.note.create({
    data: { ...parsed, tenantId, authorUserId: actor.userId },
  });
  await recordAudit({
    action: "note.added",
    tenantId: actor.tenantId,
    actorId: actor.userId,
    targetType: parsed.entityType,
    targetId: parsed.entityId,
  });
  return note;
}

export async function listNotes(
  actor: ActorContext,
  entityType: EntityType,
  entityId: string,
) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.note.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: "desc" },
  });
}

// --- Tasks / follow-ups ---

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().optional(),
  dueAt: z.coerce.date().optional(),
  assignedToUserId: z.string().optional(),
  entityType: z.nativeEnum(EntityType).optional(),
  entityId: z.string().optional(),
});
export type TaskInput = z.infer<typeof taskInputSchema>;

export async function createTask(actor: ActorContext, input: TaskInput) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const parsed = taskInputSchema.parse(input);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const task = await db.task.create({
    data: {
      tenantId,
      title: parsed.title,
      description: parsed.description ?? null,
      dueAt: parsed.dueAt ?? null,
      assignedToUserId: parsed.assignedToUserId ?? actor.userId,
      entityType: parsed.entityType ?? null,
      entityId: parsed.entityId ?? null,
      createdByUserId: actor.userId,
    },
  });
  await recordAudit({
    action: "task.created",
    tenantId: actor.tenantId,
    actorId: actor.userId,
    targetType: "TASK",
    targetId: task.id,
  });
  return task;
}

export async function completeTask(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  const task = await db.task.update({
    where: { id },
    data: { status: TaskStatus.DONE, completedAt: new Date() },
  });
  await recordAudit({
    action: "task.completed",
    tenantId: actor.tenantId,
    actorId: actor.userId,
    targetType: "TASK",
    targetId: id,
  });
  return task;
}

export async function listOpenTasks(actor: ActorContext) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.task.findMany({
    where: { status: TaskStatus.OPEN },
    orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
  });
}

export async function listTasksForEntity(
  actor: ActorContext,
  entityType: EntityType,
  entityId: string,
) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.task.findMany({
    where: { entityType, entityId },
    orderBy: [{ status: "asc" }, { dueAt: "asc" }],
  });
}
