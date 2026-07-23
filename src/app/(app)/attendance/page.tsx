import { requireActor } from "@/server/auth/current";
import { listAttendance, payrollExport, workedMinutes } from "@/server/attendance/attendance";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { formatDateTime, humanize } from "@/lib/format";

function hoursLabel(mins: number): string {
  return mins > 0 ? `${(mins / 60).toFixed(2)} h` : "—";
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const actor = await requireActor();
  const sp = await searchParams;

  const records = await listAttendance(actor);

  const canExport = hasPermission(actor, PERMISSIONS.FINANCE_VIEW) || hasPermission(actor, PERMISSIONS.WORKFORCE_MANAGE);
  const to = sp.to ? new Date(sp.to) : new Date();
  const from = sp.from ? new Date(sp.from) : new Date(to.getTime() - 30 * 86400_000);
  const payroll = canExport ? await payrollExport(actor, from, to) : [];

  return (
    <div>
      <PageHeader title="Attendance" subtitle="Clock-ins, breaks, and payroll-ready hours" />

      {canExport ? (
        <Card className="mb-4">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700">Payroll export</h2>
            <form className="flex items-end gap-2" method="get">
              <label className="text-xs text-slate-500">
                From
                <input type="date" name="from" defaultValue={from.toISOString().slice(0, 10)}
                  className="ml-1 rounded-lg border border-slate-300 px-2 py-1 text-sm" />
              </label>
              <label className="text-xs text-slate-500">
                To
                <input type="date" name="to" defaultValue={to.toISOString().slice(0, 10)}
                  className="ml-1 rounded-lg border border-slate-300 px-2 py-1 text-sm" />
              </label>
              <button className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
                Apply
              </button>
            </form>
          </div>
          {payroll.length === 0 ? (
            <p className="text-sm text-slate-400">No completed shifts in this period.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2">Employee</th>
                  <th className="py-2">Ref</th>
                  <th className="py-2">Shifts</th>
                  <th className="py-2">Total hours</th>
                </tr>
              </thead>
              <tbody>
                {payroll.map((r) => (
                  <tr key={r.reference} className="border-b border-slate-100">
                    <td className="py-2 font-medium">{r.name}</td>
                    <td className="py-2 font-mono text-xs text-slate-500">{r.reference}</td>
                    <td className="py-2">{r.shifts}</td>
                    <td className="py-2">{r.hours.toFixed(2)} h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      ) : null}

      <Card className="overflow-x-auto p-0">
        {records.length === 0 ? (
          <div className="p-6"><EmptyState title="No attendance yet" hint="Clock-ins from job pages appear here." /></div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Clock in</th>
                <th className="px-4 py-3">Clock out</th>
                <th className="px-4 py-3">Worked</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="px-4 py-3 font-medium">{r.employee.firstName} {r.employee.lastName}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDateTime(r.clockInAt)}</td>
                  <td className="px-4 py-3 text-slate-600">{r.clockOutAt ? formatDateTime(r.clockOutAt) : "—"}</td>
                  <td className="px-4 py-3">{hoursLabel(workedMinutes(r))}</td>
                  <td className="px-4 py-3">
                    <Badge tone={r.status === "CLOCKED_OUT" ? "slate" : "green"}>{humanize(r.status)}</Badge>
                    {r.manualCorrection ? <span className="ml-1 text-xs text-amber-600">(corrected)</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
