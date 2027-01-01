import { at, type Expense, endOf, shift, type Terms } from "./expenses";
import { type Data, entries, type Ledger } from "./records";

const dayMs = 86400000;
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
export const earlier = (a: string, b: string) => (a < b ? a : b);
export const later = (a: string, b: string) => (a > b ? a : b);
export const dateInMonth = (month: string, day: string) =>
  earlier(month + day.slice(-3), endOf(month));
const monthsBetween = (a: string, b: string) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 +
  Number(b.slice(5, 7)) -
  Number(a.slice(5, 7));

function recurrence(v: Terms) {
  const interval = v.interval ?? 1;
  if (v.recurrence === "Once")
    return { date: () => v.payment, first: (day: string) => Number(day > v.payment) };
  if (v.recurrence === "Weekly") {
    const days = interval * 7;
    return {
      date: (i: number) => addDays(v.payment, i * days),
      first: (day: string) =>
        Math.max(0, Math.ceil((Date.parse(day) - Date.parse(v.payment)) / (days * dayMs))),
    };
  }
  const stride = { Monthly: interval, Quarterly: 3, Yearly: 12 }[v.recurrence];
  const anchor = v.payment.slice(0, 7);
  const date = (i: number) => dateInMonth(shift(anchor, stride * i), v.payment);
  return {
    date,
    first: (day: string) => {
      const i = Math.max(0, Math.floor(monthsBetween(anchor, day.slice(0, 7)) / stride));
      return date(i) < day ? i + 1 : i;
    },
  };
}

export interface Slot {
  id: string;
  schedule: string;
  due: string;
  cut?: string;
  terms: Terms;
}
export function slots(item: Expense, from: string, through: string): Slot[] {
  const rows: Slot[] = [];
  let ordinal = 0;
  for (const [index, v] of item.versions.entries()) {
    if (v.archived || v.paused) continue;
    const start = v.moved ? v.payment : v.effective;
    const next = item.versions[index + 1]?.effective;
    const end = next ? addDays(next, -1) : through;
    const stop = v.end ? earlier(end, v.end) : end;
    const generator = recurrence(v);
    const first = generator.first(start);
    const last = generator.first(addDays(stop, 1));
    const begin = Math.max(first, generator.first(from));
    const limit = Math.min(last, generator.first(addDays(through, 1)));
    for (let i = begin; i < limit; i++) {
      const due = generator.date(i);
      rows.push({
        id: `${item.id}:${ordinal + i - first}`,
        schedule: item.id,
        due,
        cut: later(due, v.effective),
        terms: v,
      });
    }
    ordinal += Math.max(0, last - first);
  }
  return rows;
}

export function schedules(ledger: Ledger) {
  const changes = new Map(entries(ledger, "schedule").map(({ key, body }) => [key, body]));
  const items = new Map(ledger.legacy.map((row) => [row.id, row]));
  for (const [id, body] of changes) items.set(id, { id, versions: body.versions });
  return [...items.values()].map((item) => ({
    ...item,
    hidden: changes.get(item.id)?.hidden ?? false,
  }));
}

export function legacyConfirmations(ledger: Ledger) {
  const corrections = new Map(
    entries(ledger, "legacyMarker").map(({ body }) => [`${body.schedule}:${body.due}`, body]),
  );
  const matched = new Map<string, Slot>();
  const unmatched: { schedule: string; name: string; due: string }[] = [];
  for (const item of schedules(ledger)) {
    const original = ledger.legacy.find((expense) => expense.id === item.id);
    const originalDates = original?.paidDates ?? [];
    const added = [...corrections.values()].filter((row) => row.schedule === item.id && row.paid);
    const dates = new Set([...originalDates, ...added.map((row) => row.due)]);
    for (const due of dates) {
      const correction = corrections.get(`${item.id}:${due}`);
      if (correction?.paid === false) continue;
      const slot =
        original && originalDates.includes(due)
          ? slots(original, due, due)[0]
          : slots(item, due, due)[0];
      if (correction?.original && correction.occurrence)
        matched.set(correction.occurrence, { ...correction.original, id: correction.occurrence });
      else if (slot)
        matched.set(slot.id, correction?.original ? { ...correction.original, id: slot.id } : slot);
      else unmatched.push({ schedule: item.id, name: item.versions.at(-1)?.name ?? item.id, due });
    }
  }
  return { matched, unmatched };
}

export interface Bill extends Slot {
  booked: number;
  remaining: number;
  legacy: boolean;
  autoPaid: boolean;
  status: "Overdue" | "Due today" | "Upcoming" | "Part paid" | "Paid" | "Skipped" | "Settled";
  settlement?: Data<"settlement">;
}

export function bills(ledger: Ledger, from: string, through: string, now: string): Bill[] {
  const rows = new Map<string, Slot>();
  const items = new Map(schedules(ledger).map((item) => [item.id, item]));
  for (const item of items.values()) {
    for (const slot of slots(item, from, through)) rows.set(slot.id, slot);
  }
  const adjustments = new Map(
    entries(ledger, "adjustment").map(({ key, body }) => [key.slice(2), body]),
  );
  const actuals = new Map(
    entries(ledger, "settlement").map(({ key, body }) => [key.slice(2), body]),
  );
  const { matched } = legacyConfirmations(ledger);
  for (const [id, a] of adjustments) {
    const item = items.get(a.original.schedule);
    const cut = a.original.cut ?? a.original.due;
    const active = item && at(item, cut);
    if (active?.paused || active?.archived) rows.delete(id);
    else rows.set(id, { id, schedule: a.original.schedule, due: a.due, cut, terms: a.terms });
  }
  for (const [id, slot] of matched) rows.set(id, slot);
  for (const [id, a] of actuals) rows.set(id, { id, ...a.original });
  const result: Bill[] = [];
  for (const row of rows.values()) {
    if (row.due < from || row.due > through) continue;
    const settlement = actuals.get(row.id);
    const legacy = matched.has(row.id) && !settlement;
    const skipped = !settlement && !legacy && (adjustments.get(row.id)?.skipped ?? false);
    const autoPaid = Boolean(
      row.terms.automatic && row.due <= now && !settlement && !legacy && !skipped,
    );
    const booked = autoPaid
      ? row.terms.amount
      : (settlement?.movements.reduce(
          (sum, m) => sum + (m.type === "payment" ? m.amount : -m.amount),
          0,
        ) ?? 0);
    const closed = legacy || settlement?.closed || skipped || autoPaid;
    const remaining = closed ? 0 : Math.max(0, row.terms.amount - booked);
    const status = skipped
      ? "Skipped"
      : legacy || autoPaid
        ? "Paid"
        : settlement?.closed
          ? booked === row.terms.amount
            ? "Paid"
            : "Settled"
          : row.due < now
            ? "Overdue"
            : row.due === now
              ? "Due today"
              : booked > 0
                ? "Part paid"
                : "Upcoming";
    result.push({ ...row, booked, remaining, legacy, autoPaid, status, settlement });
  }
  return result.sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}

export function actionBills(ledger: Ledger, now: string, through: string) {
  const dates = schedules(ledger).flatMap((item) =>
    item.versions.map((v) => (v.moved ? v.payment : v.effective)),
  );
  dates.push(...entries(ledger, "adjustment").map(({ body }) => body.due));
  dates.push(...entries(ledger, "settlement").map(({ body }) => body.original.due));
  const first = dates.reduce(earlier, now);
  return bills(ledger, first, through, now).filter((row) => row.remaining > 0);
}

export function nextBill(ledger: Ledger, item: Expense, from: string) {
  const only = {
    ...ledger,
    legacy: ledger.legacy.filter((row) => row.id === item.id),
    entities: ledger.entities.filter(
      ({ key }) =>
        key === item.id ||
        key.startsWith(`a:${item.id}:`) ||
        key.startsWith(`p:${item.id}:`) ||
        key.startsWith(`l:${item.id}:`),
    ),
  };
  const last = item.versions.at(-1);
  return bills(
    only,
    from,
    later(`${shift(from.slice(0, 7), 121)}-01`, last?.payment ?? from),
    from,
  ).find((row) => row.remaining > 0);
}

export function monthlyEquivalent(v: Terms) {
  const factor = {
    Once: 0,
    Weekly: 52 / 12 / (v.interval ?? 1),
    Monthly: 1 / (v.interval ?? 1),
    Quarterly: 1 / 3,
    Yearly: 1 / 12,
  };
  return Math.round(v.amount * factor[v.recurrence]);
}

export function fromBill(
  item: Expense,
  cut: string,
  proposed: Terms,
  due: string,
  selectedDue: string,
) {
  const old = at(item, cut) ?? item.versions[0];
  const reanchor =
    due !== selectedDue ||
    proposed.recurrence !== old.recurrence ||
    (proposed.interval ?? 1) !== (old.interval ?? 1);
  const v: Terms = {
    ...proposed,
    effective: cut,
    start: earlier(proposed.start, due),
    payment: reanchor ? due : old.payment,
    moved: reanchor ? due < cut : old.moved && old.effective === cut,
  };
  return [...item.versions.filter((row) => row.effective < cut), v];
}

export function categoryId(label: string) {
  const bytes = new TextEncoder().encode(label.trim().normalize("NFC").toLocaleLowerCase("nl-BE"));
  return `c:${btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")}`;
}
export function categoryOf(ledger: Ledger, label: string) {
  const edits = new Map(entries(ledger, "category").map(({ key, body }) => [key, body]));
  let id = categoryId(label);
  const seen = new Set<string>();
  while (!seen.has(id)) {
    seen.add(id);
    const entry = edits.get(id);
    if (!entry) break;
    label = entry.label;
    if (!entry.merge) break;
    id = entry.merge;
  }
  return { id, label };
}
export function categoryCatalog(ledger: Ledger, labels: string[]) {
  const result = new Map<string, string>();
  for (const label of labels) {
    const category = categoryOf(ledger, label);
    if (!result.has(category.id)) result.set(category.id, category.label);
  }
  return result;
}
