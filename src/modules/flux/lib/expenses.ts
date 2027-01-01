import { z } from "zod";
export const cycles = ["Once", "Weekly", "Monthly", "Quarterly", "Yearly"] as const;
export const date = z.iso.date().refine((d) => d >= "1900-01-01");
export const terms = z
  .object({
    name: z.string().trim().min(1).max(100),
    category: z.string().trim().min(1).max(60),
    amount: z.int().positive().max(99999999999),
    recurrence: z.enum(cycles),
    start: date,
    payment: date,
    end: z.union([date, z.literal("")]),
    notes: z.string().max(1000),
    effective: date,
    archived: z.boolean(),
    paused: z.boolean().optional(),
    interval: z.int().min(1).max(120).optional(),
    automatic: z.boolean().optional(),
    essential: z.boolean().optional(),
    estimated: z.boolean().optional(),
    cardSettlement: z.boolean().optional(),
    // A replacement may start before its cut in the old series.
    moved: z.boolean().optional(),
  })
  .refine((t) => t.payment >= t.start && (!t.end || t.payment <= t.end), {
    message: "First payment must be within the start and end dates.",
  });
export type Terms = z.infer<typeof terms>;
export const expense = z.object({
  id: z.string(),
  paidDates: z.array(date).nullish(),
  versions: z.array(terms).min(1),
});
export type Expense = z.infer<typeof expense>;
export interface Payment extends Terms {
  id: string;
  due: string;
  paid: boolean;
}
const formatter = new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR" });
export const euro = (cents: number) => formatter.format(cents / 100);
export const formatCentsInput = (cents: number | null | undefined) =>
  cents == null ? "" : (cents / 100).toFixed(2).replace(".", ",");
export const shortDate = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : iso;
export const fullDate = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(`${iso}T12:00Z`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : iso;
const spendingLabels = {
  purchase: "Purchase",
  cardPurchase: "Credit card",
  cardRepayment: "Card repayment",
  refund: "Refund",
  reimbursement: "Reimbursement",
} as const;
export const spendingTypeLabel = (type: keyof typeof spendingLabels) => spendingLabels[type];
export function parseCents(value: string): number | undefined {
  const clean = value.trim().replace(/[  ]/g, " ");
  const belgian = /^(?:\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+)(?:,\d{1,2})?$/;
  const normalized = belgian.test(clean) ? clean.replace(/[. ]/g, "") : clean;
  if (!/^\d{1,9}(?:[,.]\d{1,2})?$/.test(normalized)) return undefined;
  const [whole, fraction = ""] = normalized.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export const cents = (value: string) => parseCents(value) ?? 0;
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Brussels" }).format(now);
}
export const monthName = (month: string, short = false) =>
  new Date(`${month}-01T12:00Z`).toLocaleString("en-GB", {
    month: short ? "short" : "long",
    year: short ? undefined : "numeric",
    timeZone: "UTC",
  });
export function shift(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const endOf = (month: string) =>
  new Date(Date.parse(`${shift(month, 1)}-01`) - 86400000).toISOString().slice(0, 10);
export function at(e: Expense, date: string) {
  return e.versions.findLast((v) => v.effective <= date);
}
// A revision replaces the planned schedule from its effective date onward.
export function revise(e: Expense, v: Terms): Expense {
  return { ...e, versions: [...e.versions.filter((old) => old.effective < v.effective), v] };
}
export function togglePaid(item: Expense, due: string): Expense {
  const dates = item.paidDates ?? [];
  return {
    ...item,
    paidDates: dates.includes(due) ? dates.filter((d) => d !== due) : [...dates, due].sort(),
  };
}
export function payments(expenses: Expense[], month: string) {
  const first = `${month}-01`,
    last = endOf(month);
  const rows: Payment[] = [];
  for (const e of expenses) {
    for (const [index, v] of e.versions.entries()) {
      if (v.archived || v.effective > last || v.payment > last || (v.end && v.end < first))
        continue;
      const next = e.versions[index + 1]?.effective;
      if (next && next <= first) continue;
      function include(due: string) {
        if (
          due >= first &&
          due <= last &&
          due >= v.payment &&
          due >= v.effective &&
          (!next || due < next) &&
          (!v.end || due <= v.end)
        )
          rows.push({ ...v, id: e.id, due, paid: e.paidDates?.includes(due) ?? false });
      }
      if (v.recurrence === "Once") {
        include(v.payment);
        continue;
      }
      if (v.recurrence === "Weekly") {
        const week = 604800000,
          anchor = Date.parse(v.payment);
        const n = Math.max(0, Math.ceil((Date.parse(first) - anchor) / week));
        for (let t = anchor + n * week; t <= Date.parse(last); t += week)
          include(new Date(t).toISOString().slice(0, 10));
        continue;
      }
      const [y, m] = month.split("-").map(Number);
      const [ay, am] = v.payment.split("-").map(Number);
      const interval = { Monthly: 1, Quarterly: 3, Yearly: 12 }[v.recurrence];
      if (((y - ay) * 12 + m - am) % interval === 0) {
        const due = month + v.payment.slice(7);
        include(due.localeCompare(last) > 0 ? last : due);
      }
    }
  }
  return rows.sort((a, b) => a.due.localeCompare(b.due));
}
export const sum = (rows: Payment[]) => rows.reduce((total, row) => total + row.amount, 0);
export function summary(data: Expense[], month: string) {
  const rows = payments(data, month),
    total = sum(rows);
  const once = sum(rows.filter((p) => p.recurrence === "Once"));
  const categories = new Map<string, number>();
  for (const p of rows) categories.set(p.category, (categories.get(p.category) ?? 0) + p.amount);
  const last = endOf(month);
  let annual = 0;
  for (const e of data) {
    const v = at(e, last);
    if (v && !v.archived && v.start <= last && (!v.end || v.end >= last))
      annual +=
        v.amount * { Once: 0, Weekly: 52, Monthly: 12, Quarterly: 4, Yearly: 1 }[v.recurrence];
  }
  const previous = sum(payments(data, shift(month, -1)));
  return {
    rows,
    once,
    total,
    paid: sum(rows.filter((p) => p.paid)),
    recurring: total - once,
    annual,
    monthly: Math.round(annual / 12),
    previous,
    categories: [...categories].sort((a, b) => b[1] - a[1]),
  };
}
