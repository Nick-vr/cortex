import { endOf, shift } from "./expenses";
import {
  actionBills,
  addDays,
  type Bill,
  bills,
  categoryId,
  categoryOf,
  dateInMonth,
  earlier,
  later,
  monthlyEquivalent,
  schedules,
} from "./ledger";
import { type Data, entries, type Ledger } from "./records";

export interface Flow {
  id?: string;
  date: string;
  amount: number;
  label: string;
  kind: "income" | "bill" | "spending" | "transfer" | "funding" | "card";
  gross?: number;
  protected?: number;
}
export const total = <T>(rows: T[], read: (row: T) => number) =>
  rows.reduce((sum, row) => sum + read(row), 0);
export const spendingSign = (type: Data<"spending">["type"]) =>
  type === "refund" || type === "reimbursement" ? -1 : 1;

export function incomeDates(ledger: Ledger, from: string, through: string) {
  const dates: { key: string; date: string; body: Data<"income">; received: boolean }[] = [];
  const received = new Set(
    entries(ledger, "receipt").flatMap(({ body }) =>
      body.expected && body.expectedDate ? [`${body.expected}:${body.expectedDate}`] : [],
    ),
  );
  for (const { key, body } of entries(ledger, "income")) {
    let month = later(from, body.date).slice(0, 7);
    while (`${month}-01` <= through) {
      const date =
        body.cadence === "Monthly" ? dateInMonth(month, body.anchor ?? body.date) : body.date;
      if (date >= from && date >= body.date && date <= through && (!body.end || date <= body.end)) {
        dates.push({ key, body, date, received: received.has(`${key}:${date}`) });
      }
      if (body.cadence === "Once" || (body.end && month >= body.end.slice(0, 7))) break;
      month = shift(month, 1);
    }
  }
  return dates.sort((a, b) => a.date.localeCompare(b.date));
}

export function actualFlows(ledger: Ledger, from: string, through: string, now = through): Flow[] {
  const autoCutoff = earlier(through, now);
  const autoBills =
    from <= autoCutoff
      ? bills(ledger, from, autoCutoff, now)
          .filter((row) => row.autoPaid)
          .map((row) => ({
            date: row.due,
            amount: -row.terms.amount,
            gross: -row.terms.amount,
            protected: 0,
            label: row.terms.name,
            kind: row.terms.cardSettlement ? ("card" as const) : ("bill" as const),
          }))
      : [];
  return [
    ...entries(ledger, "receipt").map(({ body }) => ({
      date: body.date,
      amount: body.amount,
      label: body.label,
      kind: "income" as const,
    })),
    ...entries(ledger, "settlement").flatMap(({ body }) =>
      body.movements.map((m) => ({
        date: m.date,
        amount: m.type === "payment" ? -m.amount + m.reserve : m.amount,
        gross: m.type === "payment" ? -m.amount : m.amount,
        protected: m.reserve,
        label: body.original.terms.name,
        kind: body.original.terms.cardSettlement ? ("card" as const) : ("bill" as const),
      })),
    ),
    ...autoBills,
    ...entries(ledger, "spending")
      .filter(({ body }) => body.type !== "cardPurchase")
      .map(({ body }) => ({
        date: body.date,
        amount: -spendingSign(body.type) * body.amount,
        label: body.label,
        kind: body.type === "cardRepayment" ? ("card" as const) : ("spending" as const),
      })),
    ...entries(ledger, "transfer").map(({ body }) => ({
      date: body.date,
      amount: body.direction === "deposit" ? -body.amount : body.amount,
      label: body.label,
      kind: "transfer" as const,
    })),
  ].filter((f) => f.date >= from && f.date <= through);
}

export function flexible(ledger: Ledger, month: string, through = endOf(month)) {
  const buckets = new Map<
    string,
    { label: string; plan: number; actual: number; assigned: boolean }
  >();
  const limits = new Map<string, Data<"allowance">>();
  for (const { body } of entries(ledger, "allowance")
    .filter(({ body }) => body.from <= endOf(month))
    .sort((a, b) => a.body.from.localeCompare(b.body.from))) {
    limits.set(categoryId(body.category), body);
  }
  for (const body of limits.values()) {
    const { id, label } = categoryOf(ledger, body.category);
    buckets.set(id, {
      label,
      plan: (buckets.get(id)?.plan ?? 0) + body.amount,
      actual: 0,
      assigned: true,
    });
  }
  const actual = entries(ledger, "spending").filter(
    ({ body }) => body.date.startsWith(month) && body.date <= through,
  );
  for (const { body } of actual) {
    if (body.type === "cardRepayment") continue;
    const { id, label } = categoryOf(ledger, body.category);
    const row = buckets.get(id) ?? { label, plan: 0, actual: 0, assigned: false };
    buckets.set(id, { ...row, actual: row.actual + spendingSign(body.type) * body.amount });
  }
  const categories = [...buckets.entries()].map(([id, row]) => ({
    id,
    ...row,
    left: row.plan - row.actual,
  }));
  return {
    categories,
    planned: total(categories, (r) => r.plan),
    spent: total(categories, (r) => r.actual),
    left: total(categories, (r) => Math.max(0, r.left)),
    overrun: total(categories, (r) => Math.max(0, -r.left)),
    refunds: total(
      actual.filter(({ body }) => body.type === "refund"),
      ({ body }) => body.amount,
    ),
    reimbursements: total(
      actual.filter(({ body }) => body.type === "reimbursement"),
      ({ body }) => body.amount,
    ),
  };
}

export function allocated(
  ledger: Ledger,
  key: string,
  initial: number,
  asOf: string,
  through: string,
  schedule?: string,
) {
  const transfers = entries(ledger, "transfer").filter(
    ({ body }) => body.target === key && body.date > asOf && body.date <= through,
  );
  const deposits = total(transfers, ({ body }) =>
    body.direction === "deposit" ? body.amount : -body.amount,
  );
  const draws = schedule
    ? total(
        entries(ledger, "settlement").filter(({ body }) => body.original.schedule === schedule),
        ({ body }) =>
          total(
            body.movements.filter((m) => m.date > asOf && m.date <= through),
            (m) => m.reserve,
          ),
      )
    : 0;
  return initial + deposits - draws;
}

export function reserveFunding(amount: number, saved: number, paydays: string[], due: string) {
  const gap = Math.max(0, amount - Math.max(0, saved));
  const dates = [...new Set(paydays)].filter((d) => d < due).sort();
  const perPayday = dates.length ? Math.ceil(gap / dates.length) : 0;
  let left = gap;
  const contributions = dates
    .map((date) => {
      const amount = Math.min(left, perPayday);
      left -= amount;
      return { date, amount };
    })
    .filter((row) => row.amount > 0);
  return { gap, dueNow: dates.length ? 0 : gap, perPayday, contributions };
}

function reservePlans(ledger: Ledger, open: Bill[], from: string, paydays: string[]) {
  const result = new Map<
    string,
    ReturnType<typeof reserveFunding> & { saved: number; bill: Bill }
  >();
  for (const { key, body } of entries(ledger, "reserve")) {
    let saved = Math.max(0, allocated(ledger, key, body.amount, body.asOf, from, body.schedule));
    let availableFrom = from;
    for (const bill of open.filter((r) => r.schedule === body.schedule)) {
      const funding = reserveFunding(
        bill.remaining,
        saved,
        paydays.filter((date) => date >= availableFrom),
        bill.due,
      );
      result.set(bill.id, { ...funding, saved: Math.min(saved, bill.remaining), bill });
      saved = Math.max(0, saved - bill.remaining);
      availableFrom = addDays(later(from, bill.due), 1);
    }
  }
  return result;
}

export function budgetCapacity(
  income: number,
  ordinary: number,
  flex: number,
  oneOffs: number,
  funding: number,
) {
  const costs = ordinary + flex + oneOffs + funding;
  return { income, ordinary, flex, oneOffs, funding, costs, capacity: income - costs };
}

export function monthlyPlan(ledger: Ledger, month: string, now: string) {
  const first = `${month}-01`;
  const last = endOf(month);
  const start = later(first, now);
  const horizon = endOf(shift(start.slice(0, 7), 12));
  const expected = incomeDates(ledger, first, last);
  const anticipated = incomeDates(ledger, start, horizon).filter(
    (r) => r.body.confirmed && !r.received && r.body.amount > 0,
  );
  const rows = bills(ledger, first, last, now);
  const planned = rows.filter((b) => b.status !== "Skipped");
  const open = actionBills(ledger, start, horizon);
  const reserves = reservePlans(
    ledger,
    open,
    start,
    anticipated.map((r) => r.date),
  );
  const reserved = new Set(entries(ledger, "reserve").map(({ body }) => body.schedule));
  const flex = flexible(ledger, month);
  const reliable = total(
    expected.filter((r) => r.body.confirmed && r.body.cadence === "Monthly"),
    (r) => r.body.amount,
  );
  const reservedInMonth = planned.filter(
    (r) => reserved.has(r.schedule) && !r.terms.cardSettlement,
  );
  const bookedUnfunded = total(reservedInMonth, (r) =>
    total(r.settlement?.movements ?? [], (m) =>
      m.type === "payment" ? m.amount - m.reserve : -m.amount,
    ),
  );
  const funding = total(
    [...reserves.values()],
    (r) =>
      total(
        r.contributions.filter((c) => c.date.startsWith(month)),
        (c) => c.amount,
      ) + (r.bill.due.startsWith(month) ? r.dueNow : 0),
  );
  const reserveTransfers = total(
    entries(ledger, "transfer").filter(
      ({ body }) => body.target.startsWith("reserve:") && body.date.startsWith(month),
    ),
    ({ body }) => (body.direction === "deposit" ? body.amount : -body.amount),
  );
  const ordinary = total(
    planned.filter(
      (r) => r.terms.recurrence !== "Once" && !reserved.has(r.schedule) && !r.terms.cardSettlement,
    ),
    budgetBill,
  );
  const oneOffs = total(
    planned.filter(
      (r) => r.terms.recurrence === "Once" && !reserved.has(r.schedule) && !r.terms.cardSettlement,
    ),
    budgetBill,
  );
  const calculation = budgetCapacity(
    reliable,
    ordinary,
    flex.planned + flex.overrun,
    oneOffs,
    Math.max(0, funding + bookedUnfunded + reserveTransfers),
  );
  const totalDays = Math.max(1, Math.round((Date.parse(last) - Date.parse(start)) / 86400000) + 1);
  const actuals = actualFlows(ledger, first, last, now);
  return {
    ...calculation,
    expected,
    rows,
    planned,
    open,
    reserves,
    flexible: flex,
    actuals,
    received: total(
      actuals.filter((r) => r.kind === "income"),
      (r) => r.amount,
    ),
    expectedReliable: total(
      expected.filter((r) => r.body.confirmed),
      (r) => r.body.amount,
    ),
    expectedIrregular: total(
      expected.filter((r) => r.body.cadence === "Once" || !r.body.confirmed),
      (r) => r.body.amount,
    ),
    daily: start > last ? 0 : Math.floor(flex.left / totalDays),
    weekly: start > last ? 0 : Math.min(flex.left, Math.floor((flex.left * 7) / totalDays)),
  };
}

function budgetBill(row: Bill) {
  return row.settlement?.closed
    ? row.booked
    : row.terms.amount + Math.max(0, row.booked - row.terms.amount);
}

export function reserveStatus(ledger: Ledger, now: string) {
  const horizon = endOf(shift(now.slice(0, 7), 12));
  const dates = incomeDates(ledger, now, horizon).filter(
    (r) => r.body.confirmed && !r.received && r.body.amount > 0,
  );
  const timeline = reservePlans(
    ledger,
    actionBills(ledger, now, horizon),
    now,
    dates.map((r) => r.date),
  );
  const items = schedules(ledger);
  return entries(ledger, "reserve").map(({ key, body }) => {
    const next = [...timeline.values()].find((r) => r.bill.schedule === body.schedule);
    const terms = next?.bill.terms ?? items.find((r) => r.id === body.schedule)?.versions.at(-1);
    return {
      key,
      body,
      next,
      balance: allocated(ledger, key, body.amount, body.asOf, now, body.schedule),
      label: terms?.name ?? body.schedule,
      monthly: terms ? monthlyEquivalent(terms) : 0,
    };
  });
}

function flexibleFlows(ledger: Ledger, from: string, through: string, now: string): Flow[] {
  const flows: Flow[] = [];
  for (let month = from.slice(0, 7); month <= through.slice(0, 7); month = shift(month, 1)) {
    const first = later(from, `${month}-01`);
    const last = earlier(through, endOf(month));
    const plan = flexible(ledger, month, now).left;
    const days = Math.round((Date.parse(last) - Date.parse(first)) / 86400000) + 1;
    // Spread integer cents over remaining dates, including the last cent.
    for (let i = 0; i < days && plan > 0; i++) {
      const amount = Math.floor((plan * (i + 1)) / days) - Math.floor((plan * i) / days);
      if (amount)
        flows.push({
          date: addDays(first, i),
          amount: -amount,
          label: "Flexible budget",
          kind: "spending",
        });
    }
  }
  return flows;
}

export function forecastRequirements(ledger: Ledger, now: string) {
  const profile = entries(ledger, "profile")[0]?.body;
  const hasBalance = profile?.balance != null && !!profile.asOf && profile.asOf <= now;
  const hasFloor = profile?.floor != null;
  const hasIncome = entries(ledger, "income").some(
    ({ body }) => body.confirmed && body.cadence === "Monthly",
  );
  const missing: string[] = [];
  if (!hasBalance) missing.push("Set spendable balance");
  if (!hasFloor) missing.push("Set minimum cash floor");
  if (!hasIncome) missing.push("Add confirmed monthly income");
  return { hasBalance, hasFloor, hasIncome, ready: missing.length === 0, missing };
}

export function cashForecast(ledger: Ledger, now: string, extra: Flow[] = []) {
  const profile = entries(ledger, "profile")[0]?.body;
  const through = endOf(shift(now.slice(0, 7), 11));
  if (
    profile?.balance == null ||
    profile.floor == null ||
    !profile.asOf ||
    profile.asOf > now ||
    !entries(ledger, "income").some(({ body }) => body.confirmed && body.cadence === "Monthly")
  )
    return null;
  const floor = profile.floor;
  const balance =
    profile.balance + total(actualFlows(ledger, addDays(profile.asOf, 1), now), (f) => f.amount);
  const fundingHorizon = endOf(shift(through.slice(0, 7), 12));
  const incomes = incomeDates(ledger, now, fundingHorizon).filter(
    (r) => r.body.confirmed && !r.received && r.body.amount > 0,
  );
  const open = actionBills(ledger, now, fundingHorizon);
  const funding = reservePlans(
    ledger,
    open,
    now,
    incomes.map((r) => r.date),
  );
  const flows: Flow[] = [
    ...incomes.map((r) => ({
      id: `income:${r.key}:${r.date}`,
      date: r.date,
      amount: r.body.amount,
      label: r.body.label,
      kind: "income" as const,
    })),
    ...open.map((bill) => {
      const reserve = funding.get(bill.id);
      const draw = (reserve?.saved ?? 0) + total(reserve?.contributions ?? [], (c) => c.amount);
      return {
        id: bill.id,
        date: later(bill.due, now),
        amount: draw - bill.remaining,
        gross: -bill.remaining,
        protected: draw,
        label: bill.terms.name,
        kind: "bill" as const,
      };
    }),
    ...[...funding.values()].flatMap((r) =>
      r.contributions.map((c) => ({
        id: `fund:${r.bill.id}:${c.date}`,
        date: c.date,
        amount: -c.amount,
        label: r.bill.terms.name,
        kind: "funding" as const,
      })),
    ),
    ...flexibleFlows(ledger, now, through, now),
    ...extra.filter((r) => r.date >= now && r.date <= through),
  ];
  const order = (f: Flow) =>
    f.kind === "funding" || f.kind === "transfer" ? 2 : f.amount > 0 ? 1 : 0;
  flows.sort((a, b) => a.date.localeCompare(b.date) || order(a) - order(b));
  let running = balance;
  const points = flows
    .filter((flow) => flow.date <= through)
    .map((flow) => {
      running += flow.amount;
      return { ...flow, balance: running };
    });
  const low = points.reduce((min, row) => (row.balance < min.balance ? row : min), {
    date: now,
    balance,
  });
  const next = incomes[0];
  const beforeNext = points.filter(
    (row) => !next || row.date < next.date || (row.date === next.date && order(row) === 0),
  );
  const nextLow = beforeNext.reduce((min, row) => (row.balance < min.balance ? row : min), {
    date: now,
    balance,
  });
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = shift(now.slice(0, 7), i);
    const rows = points.filter((p) => p.date.startsWith(month));
    const opening = points.findLast((p) => p.date < `${month}-01`)?.balance ?? balance;
    const lowest = rows.reduce((low, row) => (row.balance < low.balance ? row : low), {
      date: later(now, `${month}-01`),
      balance: opening,
    });
    return {
      month,
      opening,
      closing: rows.at(-1)?.balance ?? opening,
      lowest,
      grossBills: -total(
        rows.filter((r) => r.kind === "bill"),
        (r) => r.gross ?? 0,
      ),
    };
  });
  return {
    balance,
    floor,
    points,
    low,
    next,
    nextLow,
    months,
    through,
    closing: points.at(-1)?.balance ?? balance,
    available: Math.max(0, low.balance - floor),
    breach: balance < floor ? now : points.find((r) => r.balance < floor)?.date,
    runsOut: balance < 0 ? now : points.find((r) => r.balance < 0)?.date,
  };
}
