import Link from "next/link";
import { Card, Badge, LinkButton } from "@/components/ui";
import { humanize } from "@/lib/format";
import { generateRamsAction, createToolboxAction } from "./safety-actions";
import { ToolboxForm } from "./ToolboxForm";

interface RamsRow { id: string; reference: string; status: string; currentVersion: number }
interface BriefingRow { id: string; reference: string; title: string; type: string; signatureCount: number }
interface ScaffoldRow { id: string; reference: string; status: string }

export function SafetyPanel({
  jobId,
  canManage,
  rams,
  briefings,
  scaffold,
  hasHandover,
}: {
  jobId: string;
  canManage: boolean;
  rams: RamsRow[];
  briefings: BriefingRow[];
  scaffold: ScaffoldRow | null;
  hasHandover: boolean;
}) {
  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold text-slate-700">Safety pack</h2>

      {/* RAMS */}
      <div className="mb-4">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">RAMS</span>
          {canManage ? (
            <form action={generateRamsAction}>
              <input type="hidden" name="jobId" value={jobId} />
              <button className="text-xs font-medium text-brand-600 hover:underline">Generate RAMS</button>
            </form>
          ) : null}
        </div>
        {rams.length === 0 ? (
          <p className="text-sm text-slate-400">No RAMS yet.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {rams.map((r) => (
              <li key={r.id} className="flex items-center justify-between">
                <Link href={`/rams/${r.id}`} className="text-brand-700 hover:underline">{r.reference} (v{r.currentVersion})</Link>
                <Badge tone={r.status === "APPROVED" ? "green" : r.status === "AWAITING_APPROVAL" ? "amber" : "slate"}>{humanize(r.status)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Toolbox talks */}
      <div className="mb-4 border-t border-slate-100 pt-3">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Toolbox talks</span>
        {briefings.length === 0 ? (
          <p className="mb-2 text-sm text-slate-400">None delivered.</p>
        ) : (
          <ul className="mb-2 space-y-1 text-sm">
            {briefings.map((b) => (
              <li key={b.id} className="flex items-center justify-between">
                <Link href={`/briefings/${b.id}`} className="text-brand-700 hover:underline">{b.title}</Link>
                <span className="text-xs text-slate-400">{b.signatureCount} signed</span>
              </li>
            ))}
          </ul>
        )}
        {canManage ? <ToolboxForm jobId={jobId} /> : null}
      </div>

      {/* Handover / scaffold */}
      <div className="border-t border-slate-100 pt-3">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Handover & scaffold</span>
        {scaffold ? (
          <p className="text-sm">
            Digital twin:{" "}
            <Link href={`/scaffolds/${scaffold.id}`} className="font-medium text-brand-700 hover:underline">{scaffold.reference}</Link>{" "}
            <Badge tone={scaffold.status === "ON_HIRE" ? "green" : scaffold.status === "DEFECTS" ? "red" : "slate"}>{humanize(scaffold.status)}</Badge>
          </p>
        ) : hasHandover ? (
          <p className="text-sm text-slate-400">Handover recorded.</p>
        ) : canManage ? (
          <LinkButton href={`/jobs/${jobId}/handover`} variant="secondary">Complete handover</LinkButton>
        ) : (
          <p className="text-sm text-slate-400">No handover yet.</p>
        )}
      </div>
    </Card>
  );
}
