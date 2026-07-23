import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { requireActor } from "@/server/auth/current";
import { getScaffold, qrSvg, computeCompliance } from "@/server/safety/scaffold";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatMoney, formatDate, formatDateTime, humanize } from "@/lib/format";
import { createInspectionAction, updateDefectAction } from "./actions";
import { RaiseDefectForm } from "./RaiseDefectForm";

const STATUS_TONE: Record<string, string> = {
  ON_HIRE: "green", DEFECTS: "red", INSPECTION_OVERDUE: "amber", DISMANTLED: "slate", ERECTED: "blue",
};
const SEV_TONE: Record<string, string> = { CRITICAL: "red", MAJOR: "amber", MINOR: "slate" };

export default async function ScaffoldPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const s = await getScaffold(actor, id);
  if (!s) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.SAFETY_MANAGE);
  const canFinance = hasPermission(actor, PERMISSIONS.FINANCE_VIEW);

  const compliance = computeCompliance({ status: s.status, defects: s.defects, inspections: s.inspections });

  const hdrs = await headers();
  const proto = hdrs.get("x-forwarded-proto") ?? "http";
  const host = hdrs.get("host") ?? "localhost:3000";
  const publicUrl = `${proto}://${host}/scaffold/${s.qrToken}`;
  const qr = await qrSvg(publicUrl);

  const openDefects = s.defects.filter((d) => d.status === "OPEN" || d.status === "IN_PROGRESS");

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={`Scaffold ${s.reference}`}
        subtitle={<>{s.job.customer.name} · <Link href={`/jobs/${s.job.id}`} className="text-brand-700 hover:underline">{s.job.reference}</Link></>}
        action={
          <div className="flex items-center gap-2">
            {s.status !== "DISMANTLED" ? (
              <Badge tone={compliance.compliant ? "green" : "red"}>{compliance.compliant ? "Compliant" : "Action required"}</Badge>
            ) : null}
            <Badge tone={STATUS_TONE[s.status] ?? "slate"}>{humanize(s.status)}</Badge>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Details</h2>
            <dl className="grid grid-cols-2 gap-y-2 text-sm sm:grid-cols-3">
              <Detail label="Type" value={s.scaffoldType ?? "—"} />
              <Detail label="Lifts" value={s.lifts != null ? String(s.lifts) : "—"} />
              <Detail label="Length" value={s.lengthMetres != null ? `${s.lengthMetres} m` : "—"} />
              <Detail label="Address" value={s.address ?? "—"} />
              <Detail label="Erected" value={formatDate(s.erectedAt)} />
              <Detail label="Hire started" value={s.hireStart ? formatDate(s.hireStart) : "—"} />
              {canFinance ? <Detail label="Contract value" value={formatMoney(Number(s.job.contractValue))} /> : null}
            </dl>
            {!compliance.compliant && s.status !== "DISMANTLED" ? (
              <ul className="mt-3 space-y-1 rounded-lg bg-red-50 p-2 text-xs text-red-700">
                {compliance.reasons.map((r, i) => <li key={i}>⚠ {r}</li>)}
              </ul>
            ) : null}
          </Card>

          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700">Inspections</h2>
            </div>
            {s.inspections.length === 0 ? (
              <p className="mb-3 text-sm text-slate-400">None.</p>
            ) : (
              <ul className="mb-3 space-y-1 text-sm">
                {s.inspections.map((i) => {
                  const overdue = i.status === "SCHEDULED" && i.scheduledFor.getTime() < Date.now();
                  return (
                    <li key={i.id} className="flex items-center justify-between">
                      <span>
                        <Link href={`/inspections/${i.id}`} className="text-brand-700 hover:underline">{i.reference}</Link>{" "}
                        <span className="text-xs text-slate-500">{humanize(i.type)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {i.result ? <Badge tone={i.result === "FAIL" ? "red" : i.result === "PASS" ? "green" : "amber"}>{humanize(i.result)}</Badge> : null}
                        <Badge tone={i.status === "COMPLETED" ? "green" : overdue ? "red" : "slate"}>
                          {i.status === "SCHEDULED" ? `Due ${formatDate(i.scheduledFor)}` : humanize(i.status)}
                        </Badge>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {canManage ? (
              <form action={createInspectionAction} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <input type="hidden" name="scaffoldId" value={s.id} />
                <select name="type" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
                  {["SEVEN_DAY", "POST_ALTERATION", "POST_SEVERE_WEATHER", "DEFECT_FOLLOW_UP", "CUSTOMER_REQUESTED"].map((t) => (
                    <option key={t} value={t}>{humanize(t)}</option>
                  ))}
                </select>
                <input name="scheduledFor" type="date" className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <SubmitButton variant="secondary">Schedule inspection</SubmitButton>
              </form>
            ) : null}
          </Card>

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Defects</h2>
            {s.defects.length === 0 ? (
              <p className="mb-3 text-sm text-slate-400">No defects recorded.</p>
            ) : (
              <ul className="mb-3 space-y-2 text-sm">
                {s.defects.map((d) => (
                  <li key={d.id} className="rounded-lg border border-slate-100 p-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{d.reference}</span>
                      <span className="flex items-center gap-2">
                        <Badge tone={SEV_TONE[d.severity] ?? "slate"}>{humanize(d.severity)}</Badge>
                        <Badge tone={d.status === "CLOSED" || d.status === "RESOLVED" ? "green" : "amber"}>{humanize(d.status)}</Badge>
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">{d.description}</p>
                    {canManage && d.status !== "CLOSED" ? (
                      <form action={updateDefectAction} className="mt-2 flex flex-wrap gap-2">
                        <input type="hidden" name="scaffoldId" value={s.id} />
                        <input type="hidden" name="defectId" value={d.id} />
                        <input name="resolution" placeholder="Resolution note" className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs" />
                        <button name="status" value="CLOSED" className="rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700">Close</button>
                      </form>
                    ) : d.resolution ? (
                      <p className="mt-1 text-xs text-slate-400">Resolution: {d.resolution}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {canManage ? <div className="border-t border-slate-100 pt-3"><RaiseDefectForm scaffoldId={s.id} /></div> : null}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">QR scafftag</h2>
            <div className="mx-auto max-w-[200px]" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="mt-2 break-all text-xs text-slate-400">{publicUrl}</p>
            <p className="mt-1 text-xs text-slate-500">Scanning shows the public, approved status only.</p>
          </Card>

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Crew & materials</h2>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Crew</p>
            {s.job.assignments.length === 0 ? <p className="text-sm text-slate-400">—</p> : (
              <ul className="mb-2 text-sm">{s.job.assignments.map((a) => <li key={a.id}>{a.employee.firstName} {a.employee.lastName}</li>)}</ul>
            )}
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Materials</p>
            {s.job.materials.length === 0 ? <p className="text-sm text-slate-400">—</p> : (
              <ul className="text-sm">{s.job.materials.map((m) => <li key={m.id}>{Number(m.quantity)}{m.unit ? ` ${m.unit}` : ""} × {m.description}</li>)}</ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Summary</h2>
            <dl className="space-y-1 text-sm">
              <Detail label="Open defects" value={String(openDefects.length)} />
              <Detail label="Inspections" value={String(s.inspections.length)} />
              {s.handover ? <Detail label="Handover" value={s.handover.reference} /> : null}
            </dl>
            <p className="mt-3 text-xs text-slate-400">Variations & live profit arrive in Phase 6.</p>
          </Card>

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Timeline</h2>
            <ol className="space-y-2 text-sm">
              {s.timeline.map((t) => (
                <li key={t.id} className="border-l-2 border-slate-200 pl-3">
                  <p className="text-slate-700">{t.message}</p>
                  <p className="text-xs text-slate-400">{formatDateTime(t.createdAt)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
