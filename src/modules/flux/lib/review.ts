import { z } from "zod";
import { actualFlows, flexible, spendingSign, total } from "./budget";
import { endOf } from "./expenses";
import { bills, categoryOf, legacyConfirmations, schedules } from "./ledger";
import { entries, type Ledger, ledgerSchema } from "./records";

export function monthlyReview(ledger: Ledger, month: string, now: string) {
  const first = `${month}-01`;
  const last = endOf(month);
  const scheduled = bills(ledger, first, last, now).filter((row) => row.status !== "Skipped");
  const flows = actualFlows(ledger, first, last, now);
  const actual = [
    ...entries(ledger, "settlement")
      .filter(({ body }) => !body.original.terms.cardSettlement)
      .flatMap(({ body }) =>
        body.movements
          .filter((m) => m.date.startsWith(month))
          .map((row) => ({
            ...row,
            name: body.original.terms.name,
            category: body.original.terms.category,
            due: body.original.due,
            net: row.type === "payment" ? row.amount : -row.amount,
          })),
      ),
    ...scheduled
      .filter((row) => row.autoPaid && !row.terms.cardSettlement)
      .map((row) => ({
        id: `auto:${row.id}`,
        date: row.due,
        amount: row.terms.amount,
        reserve: 0,
        type: "payment" as const,
        name: row.terms.name,
        category: row.terms.category,
        due: row.due,
        net: row.terms.amount,
      })),
  ];
  const spend = entries(ledger, "spending").filter(
    ({ body }) => body.date.startsWith(month) && body.type !== "cardRepayment",
  );
  const cats = new Map<string, { name: string; planned: number; booked: number }>();
  function add(label: string, planned: number, booked: number) {
    const { id, label: name } = categoryOf(ledger, label);
    const previous = cats.get(id);
    cats.set(id, {
      name: previous?.name ?? name,
      planned: (previous?.planned ?? 0) + planned,
      booked: (previous?.booked ?? 0) + booked,
    });
  }
  for (const row of scheduled)
    if (!row.terms.cardSettlement) add(row.terms.category, row.terms.amount, 0);
  for (const row of actual) add(row.category, 0, row.net);
  for (const row of flexible(ledger, month).categories) {
    const previous = cats.get(row.id);
    cats.set(row.id, {
      name: previous?.name ?? row.label,
      planned: (previous?.planned ?? 0) + row.plan,
      booked: previous?.booked ?? 0,
    });
  }
  for (const { body } of spend) add(body.category, 0, spendingSign(body.type) * body.amount);
  const reconciliation = entries(ledger, "reconciliation").find(
    ({ key }) => key === `reconcile:${month}`,
  )?.body;
  const income = total(
    flows.filter((f) => f.kind === "income"),
    (f) => f.amount,
  );
  const transfers = entries(ledger, "transfer").filter(({ body }) => body.date.startsWith(month));
  const netSavings = total(
    transfers.filter(({ body }) => !body.target.startsWith("reserve:")),
    ({ body }) => (body.direction === "deposit" ? body.amount : -body.amount),
  );
  const netTransfers = -total(
    flows.filter((f) => f.kind === "transfer"),
    (f) => f.amount,
  );
  const netCash = total(flows, (f) => f.amount);
  return {
    scheduled,
    actual,
    spend,
    flows,
    income,
    netSavings,
    netTransfers,
    netCash,
    reconciliation,
    categories: [...cats]
      .map(([id, row]) => ({ id, ...row }))
      .sort((a, b) => b.planned - a.planned || b.booked - a.booked),
    booked: total(actual, (r) => r.net),
    planned: total(scheduled, (r) => r.terms.amount),
    flexibleActual: total(spend, ({ body }) => spendingSign(body.type) * body.amount),
    closing: reconciliation ? reconciliation.opening + netCash : null,
    difference: reconciliation ? reconciliation.closing - reconciliation.opening - netCash : null,
    rate: income > 0 ? netSavings / income : null,
    legacy: total(
      scheduled.filter((r) => r.legacy),
      (r) => r.terms.amount,
    ),
  };
}

const exportSchema = z.object({
  format: z.literal("cortex-flux"),
  version: z.literal(1),
  capturedAt: z.iso.datetime(),
  pending: z.int().nonnegative(),
  ledger: ledgerSchema,
});
export const jsonExport = (
  ledger: Ledger,
  pending: number,
  capturedAt = new Date().toISOString(),
) => JSON.stringify({ format: "cortex-flux", version: 1, capturedAt, pending, ledger }, null, 2);
export function verifyRestore(raw: string) {
  const snapshot = exportSchema.parse(JSON.parse(raw));
  const { ledger } = snapshot;
  const scheduleIds = new Set(schedules(ledger).map((row) => row.id));
  const targetIds = new Set(["long-term", "emergency", ...ledger.entities.map((e) => e.key)]);
  const warnings: string[] = [];
  if (snapshot.pending)
    warnings.push(
      `This snapshot includes ${snapshot.pending} pending edits. Verify sync before considering a live import.`,
    );
  const brokenSchedules = ledger.entities.filter(
    ({ body }) =>
      body &&
      (((body.kind === "settlement" || body.kind === "adjustment") &&
        !scheduleIds.has(body.original.schedule)) ||
        ((body.kind === "reserve" || body.kind === "legacyMarker") &&
          !scheduleIds.has(body.schedule))),
  );
  if (brokenSchedules.length)
    warnings.push(`${brokenSchedules.length} records reference a missing bill.`);
  const brokenTransfers = entries(ledger, "transfer").filter(
    ({ body }) => !targetIds.has(body.target),
  );
  if (brokenTransfers.length)
    warnings.push(`${brokenTransfers.length} transfers reference a missing fund.`);
  const unmatched = legacyConfirmations(ledger).unmatched.length;
  if (unmatched) warnings.push(`${unmatched} legacy dates need reconciliation.`);
  return {
    schedules: scheduleIds.size,
    settlements: entries(ledger, "settlement").length,
    goals: entries(ledger, "goal").length,
    entries: ledger.entities.length,
    legacy: ledger.legacy.length,
    warnings,
  };
}
function escapeCell(value: unknown) {
  if (typeof value === "number") return String(value);
  let string = typeof value === "string" ? value : value === undefined ? "" : JSON.stringify(value);
  if (/^[\s\uFEFF]*[=+\-@]/.test(string) || /^[\t\r\n]/.test(string)) string = `'${string}`;
  return `"${string.replaceAll('"', '""')}"`;
}
export function csvExport(ledger: Ledger) {
  const rows: unknown[][] = [
    ["type", "id", "date", "name", "category", "amount_eur_cents", "details"],
  ];
  for (const schedule of schedules(ledger)) {
    for (const version of schedule.versions)
      rows.push([
        "schedule",
        schedule.id,
        version.effective,
        version.name,
        version.category,
        version.amount,
        { ...version, hidden: schedule.hidden },
      ]);
  }
  for (const record of ledger.legacy)
    for (const date of record.paidDates ?? [])
      rows.push(["legacy_paid_marker", record.id, date, "", "", "", ""]);
  for (const { key, body } of ledger.entities) {
    if (!body || body.kind === "schedule") continue;
    if (body.kind === "settlement") {
      for (const m of body.movements)
        rows.push([
          m.type,
          key,
          m.date,
          body.original.terms.name,
          body.original.terms.category,
          m.amount,
          {
            due: body.original.due,
            reserve: m.reserve,
            closed: body.closed,
            original: m.correctedFrom,
          },
        ]);
    } else {
      rows.push([
        body.kind,
        key,
        "date" in body
          ? body.date
          : "asOf" in body
            ? body.asOf
            : "deadline" in body
              ? body.deadline
              : "",
        "label" in body ? body.label : "",
        "category" in body ? body.category : "",
        "amount" in body
          ? body.amount
          : "target" in body && typeof body.target === "number"
            ? body.target
            : "",
        body,
      ]);
    }
  }
  return rows.map((row) => row.map(escapeCell).join(";")).join("\r\n");
}
