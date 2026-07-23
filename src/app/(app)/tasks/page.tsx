import { requireActor } from "@/server/auth/current";
import { listOpenTasks } from "@/server/commercial/activity";
import { PageHeader, Card, EmptyState, SubmitButton } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { completeTaskAction } from "./actions";

export default async function TasksPage() {
  const actor = await requireActor();
  const tasks = await listOpenTasks(actor);
  const now = Date.now();

  return (
    <div className="max-w-3xl">
      <PageHeader title="Tasks" subtitle="Follow-ups and reminders" />
      {tasks.length === 0 ? (
        <EmptyState title="Nothing outstanding" hint="Follow-up tasks appear here — e.g. chasing sent quotes." />
      ) : (
        <div className="space-y-2">
          {tasks.map((t) => {
            const overdue = t.dueAt && t.dueAt.getTime() < now;
            return (
              <Card key={t.id} className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-800">{t.title}</p>
                  <p className={`text-xs ${overdue ? "text-red-600" : "text-slate-400"}`}>
                    {t.dueAt ? `Due ${formatDate(t.dueAt)}${overdue ? " · overdue" : ""}` : "No due date"}
                  </p>
                </div>
                <form action={completeTaskAction}>
                  <input type="hidden" name="id" value={t.id} />
                  <SubmitButton variant="secondary">Complete</SubmitButton>
                </form>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
