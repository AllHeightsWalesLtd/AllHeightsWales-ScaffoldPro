import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getJobFull, JOB_STATUS_FLOW } from "@/server/jobs/operations";
import { listEmployees } from "@/server/workforce/employees";
import { listVehicles } from "@/server/fleet/vehicles";
import { listRamsForJob } from "@/server/safety/rams";
import { listBriefingsForJob } from "@/server/safety/briefings";
import { listStock } from "@/server/inventory/inventory";
import { computeJobProfit, type JobProfit } from "@/server/jobs/profitability";
import { forTenant } from "@/server/db/client";
import { SafetyPanel } from "./SafetyPanel";
import { LogisticsPanel } from "./LogisticsPanel";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatMoney, formatDate, formatDateTime, humanize } from "@/lib/format";
import {
  removeAssignmentAction,
  addMaterialAction,
  updateProgressAction,
  setStatusAction,
  completeJobAction,
  clockInAction,
  clockOutAction,
} from "./actions";
import {
  SchedulePanel,
  CrewAllocatePanel,
  VehicleAllocatePanel,
  PhotoUploader,
} from "./panels";

const STATUS_TONE: Record<string, string> = {
  COMPLETED: "green", CLOSED: "green", CANCELLED: "red", PAUSED: "amber",
  IN_PROGRESS: "blue", SCHEDULED: "purple", AWAITING_SCHEDULING: "slate",
};

export default async function JobDashboardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const job = await getJobFull(actor, id);
  if (!job) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.JOB_MANAGE);

  const [employees, vehicles] = canManage
    ? await Promise.all([listEmployees(actor), listVehicles(actor)])
    : [[], []];

  // Safety pack data.
  const canSafety = hasPermission(actor, PERMISSIONS.SAFETY_VIEW);
  const [ramsDocs, briefings, scaffold] = canSafety
    ? await Promise.all([
        listRamsForJob(actor, id),
        listBriefingsForJob(actor, id),
        forTenant(actor.tenantId!).scaffold.findFirst({ where: { jobId: id }, select: { id: true, reference: true, status: true } }),
      ])
    : [[], [], null];
  const hasHandover =
    (await forTenant(actor.tenantId!).handover.count({ where: { jobId: id } })) > 0;

  // Logistics + profitability data.
  const canManageJob = hasPermission(actor, PERMISSIONS.JOB_MANAGE);
  const canFinance = hasPermission(actor, PERMISSIONS.FINANCE_VIEW);
  const db2 = forTenant(actor.tenantId!);
  const [jobMaterials, loadSheets, stockRows] = await Promise.all([
    db2.jobMaterial.findMany({ where: { jobId: id, stockItemId: { not: null } }, include: { stockItem: { select: { name: true } } } }),
    db2.loadSheet.findMany({ where: { jobId: id }, orderBy: { createdAt: "desc" }, select: { id: true, reference: true, status: true } }),
    canManageJob ? listStock(actor) : Promise.resolve([]),
  ]);
  let jobProfit: JobProfit | null = null;
  if (canFinance) {
    jobProfit = await computeJobProfit(actor, id).catch(() => null);
  }

  const empOptions = employees.map((e) => ({
    id: e.id,
    name: `${e.firstName} ${e.lastName}`,
    role: e.jobRole,
  }));
  const vehOptions = vehicles.map((v) => ({
    id: v.id,
    label: `${v.registration}${v.make ? ` · ${v.make}` : ""}`,
  }));
  const openAttendance = job.attendance.filter((a) => a.status !== "CLOCKED_OUT");

  return (
    <div>
      <PageHeader
        title={`Job ${job.reference}`}
        subtitle={`${job.customer.name}${job.site ? ` · ${job.site.name}` : ""}`}
        action={<Badge tone={STATUS_TONE[job.status] ?? "slate"}>{humanize(job.status)}</Badge>}
      />

      {/* Progress + key facts */}
      <Card className="mb-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">Progress</span>
          <span>{job.progressPercent}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-brand-600" style={{ width: `${job.progressPercent}%` }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Fact label="Priority" value={humanize(job.priority)} />
          <Fact label="Scheduled" value={job.scheduledStart ? formatDate(job.scheduledStart) : "—"} />
          <Fact label="Supervisor" value={job.supervisor ? `${job.supervisor.firstName} ${job.supervisor.lastName}` : "—"} />
          <Fact label="Contract value" value={formatMoney(Number(job.contractValue))} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Crew */}
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Crew</h2>
            {job.assignments.length === 0 ? (
              <p className="mb-3 text-sm text-slate-400">No crew allocated.</p>
            ) : (
              <ul className="mb-3 space-y-1 text-sm">
                {job.assignments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between">
                    <span>{a.employee.firstName} {a.employee.lastName} <span className="text-xs text-slate-400">{a.employee.jobRole}</span></span>
                    {canManage ? (
                      <form action={removeAssignmentAction}>
                        <input type="hidden" name="assignmentId" value={a.id} />
                        <input type="hidden" name="jobId" value={job.id} />
                        <button className="text-xs text-red-600 hover:underline">Remove</button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {canManage ? <CrewAllocatePanel jobId={job.id} employees={empOptions} /> : null}
          </Card>

          {/* Vehicles */}
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Vehicles</h2>
            {job.vehicleAssignments.length === 0 ? (
              <p className="mb-3 text-sm text-slate-400">No vehicles allocated.</p>
            ) : (
              <ul className="mb-3 space-y-1 text-sm">
                {job.vehicleAssignments.map((v) => (
                  <li key={v.id}>{v.vehicle.registration} <span className="text-xs text-slate-400">{v.vehicle.make}</span></li>
                ))}
              </ul>
            )}
            {canManage ? <VehicleAllocatePanel jobId={job.id} vehicles={vehOptions} /> : null}
          </Card>

          {/* Materials */}
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Materials</h2>
            {job.materials.length === 0 ? (
              <p className="mb-3 text-sm text-slate-400">No materials allocated.</p>
            ) : (
              <ul className="mb-3 space-y-1 text-sm">
                {job.materials.map((m) => (
                  <li key={m.id}>{Number(m.quantity)}{m.unit ? ` ${m.unit}` : ""} × {m.description}</li>
                ))}
              </ul>
            )}
            {canManage ? (
              <form action={addMaterialAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="jobId" value={job.id} />
                <input name="description" placeholder="Material" required className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <input name="quantity" type="number" step="any" defaultValue={1} className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <input name="unit" placeholder="unit" className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <SubmitButton variant="secondary">Add</SubmitButton>
              </form>
            ) : null}
          </Card>

          {/* Photos */}
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Site photos</h2>
            {job.photos.length === 0 ? (
              <p className="mb-3 text-sm text-slate-400">No photos yet.</p>
            ) : (
              <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {job.photos.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.id} src={p.url} alt={p.caption ?? "Site photo"} className="h-24 w-full rounded-lg object-cover" />
                ))}
              </div>
            )}
            {hasPermission(actor, PERMISSIONS.SAFETY_VIEW) ? <PhotoUploader jobId={job.id} /> : null}
          </Card>

          {canSafety ? (
            <SafetyPanel
              jobId={job.id}
              canManage={hasPermission(actor, PERMISSIONS.SAFETY_MANAGE)}
              rams={ramsDocs.map((r) => ({ id: r.id, reference: r.reference, status: r.status, currentVersion: r.currentVersion }))}
              briefings={briefings.map((b) => ({ id: b.id, reference: b.reference, title: b.title, type: b.type, signatureCount: b.signatureCount }))}
              scaffold={scaffold}
              hasHandover={hasHandover}
            />
          ) : null}

          <LogisticsPanel
            jobId={job.id}
            canManage={canManageJob}
            materials={jobMaterials.map((m) => ({ id: m.id, name: m.stockItem?.name ?? m.description, quantity: Number(m.quantity), reserved: Number(m.reservedQuantity) }))}
            stock={stockRows.map((s) => ({ id: s.id, label: `${s.name} (${s.availableQuantity} avail)` }))}
            vehicles={vehOptions.map((v) => ({ id: v.id, label: v.label }))}
            loadSheets={loadSheets}
            profit={jobProfit}
          />
        </div>

        {/* Right column: scheduling, progress, attendance, timeline */}
        <div className="space-y-4">
          {canManage ? (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-slate-700">
                {job.scheduledStart ? "Reschedule" : "Schedule"}
              </h2>
              <SchedulePanel
                jobId={job.id}
                supervisors={empOptions}
                defaultSupervisorId={job.supervisorEmployeeId}
                defaultPriority={job.priority}
              />
            </Card>
          ) : null}

          {canManage ? (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Progress & status</h2>
              <form action={updateProgressAction} className="mb-3 space-y-2">
                <input type="hidden" name="jobId" value={job.id} />
                <input name="percent" type="number" min={0} max={100} defaultValue={job.progressPercent}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <input name="note" placeholder="Progress note (optional)" className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <SubmitButton variant="secondary">Update progress</SubmitButton>
              </form>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <form action={completeJobAction}>
                  <input type="hidden" name="jobId" value={job.id} />
                  <SubmitButton>Mark completed</SubmitButton>
                </form>
                <form action={setStatusAction} className="flex gap-1">
                  <input type="hidden" name="jobId" value={job.id} />
                  <select name="status" defaultValue={job.status} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
                    {JOB_STATUS_FLOW.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                  </select>
                  <SubmitButton variant="secondary">Set</SubmitButton>
                </form>
              </div>
            </Card>
          ) : null}

          {/* Attendance */}
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Attendance</h2>
            {job.attendance.length === 0 ? (
              <p className="mb-3 text-sm text-slate-400">No one clocked in yet.</p>
            ) : (
              <ul className="mb-3 space-y-1 text-sm">
                {job.attendance.map((a) => (
                  <li key={a.id} className="flex items-center justify-between">
                    <span>{a.employee.firstName} {a.employee.lastName}</span>
                    <span className="flex items-center gap-2">
                      <Badge tone={a.status === "CLOCKED_OUT" ? "slate" : "green"}>{humanize(a.status)}</Badge>
                      {canManage && a.status !== "CLOCKED_OUT" ? (
                        <form action={clockOutAction}>
                          <input type="hidden" name="recordId" value={a.id} />
                          <input type="hidden" name="jobId" value={job.id} />
                          <button className="text-xs text-brand-600 hover:underline">Clock out</button>
                        </form>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {canManage && job.assignments.length > 0 ? (
              <form action={clockInAction} className="flex gap-2 border-t border-slate-100 pt-3">
                <input type="hidden" name="jobId" value={job.id} />
                <select name="employeeId" className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
                  {job.assignments
                    .filter((a) => !openAttendance.some((o) => o.employeeId === a.employeeId))
                    .map((a) => (
                      <option key={a.employeeId} value={a.employeeId}>
                        {a.employee.firstName} {a.employee.lastName}
                      </option>
                    ))}
                </select>
                <SubmitButton variant="secondary">Clock in</SubmitButton>
              </form>
            ) : null}
          </Card>

          {/* Timeline */}
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Timeline</h2>
            <ol className="space-y-2 text-sm">
              {job.timeline.map((t) => (
                <li key={t.id} className="border-l-2 border-slate-200 pl-3">
                  <p className="text-slate-700">{t.message}</p>
                  <p className="text-xs text-slate-400">{formatDateTime(t.createdAt)}</p>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Links</h2>
            <ul className="space-y-1 text-sm">
              <li><Link href={`/customers/${job.customerId}`} className="text-brand-700 hover:underline">Customer</Link></li>
              {job.quote ? <li><Link href={`/quotes/${job.quote.id}`} className="text-brand-700 hover:underline">Quote {job.quote.reference}</Link></li> : null}
            </ul>
            <p className="mt-3 text-xs text-slate-400">Inspections and live profitability arrive in Phase 4 and Phase 6.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}
