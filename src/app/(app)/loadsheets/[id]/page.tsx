import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getLoadSheet } from "@/server/inventory/loadsheets";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatDateTime, humanize } from "@/lib/format";
import { markLoadedAction } from "./actions";
import { ReturnForm } from "./ReturnForm";

const TONE: Record<string, string> = {
  RETURNED: "green", ON_SITE: "blue", PARTIALLY_RETURNED: "amber", LOADED: "blue", DRAFT: "slate",
};

export default async function LoadSheetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const sheet = await getLoadSheet(actor, id);
  if (!sheet) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.YARD_MANAGE);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={`Load sheet ${sheet.reference}`}
        subtitle={<><Link href={`/jobs/${sheet.job.id}`} className="text-brand-700 hover:underline">{sheet.job.reference}</Link> · {sheet.job.customer.name}</>}
        action={<Badge tone={TONE[sheet.status] ?? "slate"}>{humanize(sheet.status)}</Badge>}
      />

      <Card className="mb-4">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Materials</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-1">Item</th><th className="py-1">Qty</th><th className="py-1">Returned</th><th className="py-1">Damaged</th><th className="py-1">Missing</th>
            </tr>
          </thead>
          <tbody>
            {sheet.lines.map((l) => (
              <tr key={l.id} className="border-b border-slate-100">
                <td className="py-1.5">{l.stockItem.name}</td>
                <td className="py-1.5">{Number(l.quantity)}</td>
                <td className="py-1.5">{Number(l.returnedQuantity)}</td>
                <td className="py-1.5">{Number(l.damagedQuantity) || "—"}</td>
                <td className="py-1.5">{Number(l.missingQuantity) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex gap-6 text-xs text-slate-500">
          <span>Loaded: {sheet.loadTime ? formatDateTime(sheet.loadTime) : "—"}</span>
          <span>Returned: {sheet.returnTime ? formatDateTime(sheet.returnTime) : "—"}</span>
        </div>
      </Card>

      {canManage && sheet.status === "DRAFT" ? (
        <Card>
          <form action={markLoadedAction}>
            <input type="hidden" name="loadSheetId" value={sheet.id} />
            <SubmitButton>Mark as loaded</SubmitButton>
          </form>
        </Card>
      ) : null}

      {canManage && (sheet.status === "ON_SITE" || sheet.status === "PARTIALLY_RETURNED") ? (
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Process return</h2>
          <ReturnForm
            loadSheetId={sheet.id}
            lines={sheet.lines.map((l) => ({ id: l.id, name: l.stockItem.name, quantity: Number(l.quantity) }))}
          />
        </Card>
      ) : null}
    </div>
  );
}
