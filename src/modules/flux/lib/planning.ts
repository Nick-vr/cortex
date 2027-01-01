import { allocated, type cashForecast, type Flow, incomeDates, total } from "./budget";
import { endOf, shift, type Terms } from "./expenses";
import { addDays, schedules } from "./ledger";
import { entries, type Ledger, overlay, type Patch, patch } from "./records";

export function contributionDates(ledger: Ledger, from: string, through: string) {
  const dates = incomeDates(ledger, from, through).filter(
    (r) => r.body.confirmed && r.body.cadence === "Monthly" && r.body.amount > 0,
  );
  const firstInMonth = new Map<string, string>();
  for (const { date } of dates) {
    const month = date.slice(0, 7);
    if (!firstInMonth.has(month)) firstInMonth.set(month, date);
  }
  return [...firstInMonth.values()];
}
export function goalRequirement(target: number, saved: number, dates: string[]) {
  const remaining = Math.max(0, target - saved);
  if (!remaining) return { remaining, monthly: 0 };
  return { remaining, monthly: dates.length ? Math.ceil(remaining / dates.length) : null };
}
export function goalPlan(ledger: Ledger, now: string, capacity: number) {
  const horizon = endOf(shift(now.slice(0, 7), 600));
  const paydays = contributionDates(ledger, now, horizon);
  let residual = Math.max(0, capacity);
  const rows = entries(ledger, "goal").sort(
    (a, b) =>
      a.body.priority - b.body.priority ||
      a.body.deadline.localeCompare(b.body.deadline) ||
      a.key.localeCompare(b.key),
  );
  const goals = rows.map(({ key, body }) => {
    const saved = Math.max(0, allocated(ledger, key, body.allocated, body.asOf, now));
    const dates = paydays.filter((date) => date <= body.deadline);
    const { remaining, monthly } = goalRequirement(body.target, saved, dates);
    const affordable = paydays.length ? Math.min(residual, monthly ?? remaining, remaining) : 0;
    residual -= affordable;
    const finish = affordable ? paydays[Math.ceil(remaining / affordable) - 1] : undefined;
    const shortfall =
      remaining === 0 ? 0 : monthly === null ? remaining : Math.max(0, monthly - affordable);
    return {
      key,
      body,
      saved,
      remaining,
      dates: dates.length,
      monthly,
      affordable,
      finish,
      shortfall,
      overdue: body.deadline < now && remaining > 0,
      onTime: remaining === 0 || (!!finish && finish <= body.deadline),
    };
  });
  const flows: Flow[] = goals.flatMap((goal) => {
    let remaining = goal.remaining;
    return paydays.flatMap((date) => {
      const transfer = Math.min(remaining, goal.affordable);
      remaining -= transfer;
      return transfer > 0
        ? [{ date, amount: -transfer, label: goal.body.label, kind: "transfer" as const }]
        : [];
    });
  });
  return {
    goals,
    residual,
    flows,
    monthlyRequired: total(goals, (g) => g.monthly ?? 0),
    monthlyAffordable: capacity > 0 ? capacity - residual : 0,
    unresolved: goals.some((g) => g.remaining > 0 && !g.onTime),
    dueNow: total(
      goals.filter((g) => !g.dates),
      (g) => g.remaining,
    ),
  };
}

export type ScenarioKind =
  "baseline" | "raise" | "car" | "cancel" | "purchase" | "invest" | "loss" | "delay";
export interface Scenario {
  kind: ScenarioKind;
  date: string;
  amount: number;
  monthly: number;
  income: string;
  cancel: string[];
  delayDays: number;
}
function scenarioBill(
  name: string,
  amount: number,
  due: string,
  recurrence: Terms["recurrence"],
): Terms {
  return {
    name,
    amount,
    category: "Scenario",
    recurrence,
    start: due,
    payment: due,
    effective: due,
    end: "",
    notes: "",
    archived: false,
  };
}
export function scenarioLedger(ledger: Ledger, scenario: Scenario): Ledger {
  const changes: Patch[] = [];
  if (scenario.kind === "car" || scenario.kind === "purchase") {
    if (scenario.amount > 0)
      changes.push(
        patch(ledger, "scenario:purchase", {
          kind: "schedule",
          versions: [
            scenarioBill(
              scenario.kind === "car" ? "Car purchase" : "Extra purchase",
              scenario.amount,
              scenario.date,
              "Once",
            ),
          ],
        }),
      );
    if (scenario.kind === "car" && scenario.monthly > 0)
      changes.push(
        patch(ledger, "scenario:car", {
          kind: "schedule",
          versions: [scenarioBill("Car running costs", scenario.monthly, scenario.date, "Monthly")],
        }),
      );
  }
  if (scenario.kind === "cancel") {
    for (const row of schedules(ledger).filter((r) => scenario.cancel.includes(r.id))) {
      const terms = row.versions.findLast((v) => v.effective <= scenario.date) ?? row.versions[0];
      changes.push(
        patch(ledger, row.id, {
          kind: "schedule",
          versions: [
            ...row.versions.filter((v) => v.effective < scenario.date),
            { ...terms, moved: false, effective: scenario.date, archived: true },
          ],
        }),
      );
    }
  }
  if (["raise", "loss", "delay"].includes(scenario.kind)) {
    const incomes = incomeDates(ledger, scenario.date, endOf(shift(scenario.date.slice(0, 7), 2)));
    const affected = incomes.find((r) => r.key === scenario.income && !r.received);
    if (affected) {
      const before = addDays(affected.date, -1);
      const later = incomes.find((r) => r.key === scenario.income && r.date > affected.date);
      changes.push(
        patch(
          ledger,
          affected.key,
          before >= affected.body.date ? { ...affected.body, end: before } : null,
        ),
      );
      if (scenario.kind === "delay") {
        changes.push(
          patch(ledger, "scenario:delayed", {
            ...affected.body,
            cadence: "Once",
            date: addDays(affected.date, scenario.delayDays),
            end: undefined,
          }),
        );
        if (later)
          changes.push(
            patch(ledger, "scenario:income", {
              ...affected.body,
              date: later.date,
              anchor: affected.body.anchor ?? affected.body.date,
            }),
          );
      } else {
        changes.push(
          patch(ledger, "scenario:income", {
            ...affected.body,
            date: affected.date,
            anchor: affected.body.anchor ?? affected.body.date,
            amount: scenario.kind === "raise" ? affected.body.amount + scenario.amount : 0,
          }),
        );
      }
    }
  }
  return changes.length ? overlay(ledger, { id: "scenario", label: "Scenario", changes }) : ledger;
}

export function sustainableMonthly(
  forecast: NonNullable<ReturnType<typeof cashForecast>>,
  dates: string[],
) {
  let cap = Number.POSITIVE_INFINITY;
  let count = 0;
  let balance = forecast.balance;
  let cursor = 0;
  for (const date of dates.filter((d) => d <= forecast.through)) {
    while (cursor < forecast.points.length && forecast.points[cursor].date <= date) {
      balance = forecast.points[cursor++].balance;
      if (count) cap = Math.min(cap, Math.floor((balance - forecast.floor) / count));
    }
    count++;
    cap = Math.min(cap, Math.floor((balance - forecast.floor) / count));
  }
  for (; cursor < forecast.points.length && count; cursor++)
    cap = Math.min(cap, Math.floor((forecast.points[cursor].balance - forecast.floor) / count));
  return forecast.breach || !Number.isFinite(cap) ? 0 : Math.max(0, cap);
}

export function allocateResidual(
  capacity: number,
  monthlyLimit: number,
  share: number,
  choice: "cash" | "debt" | "invest",
  fixed?: number,
) {
  const possible = Math.max(0, Math.min(capacity, monthlyLimit));
  const amount = Math.min(possible, fixed ?? Math.floor((possible * share) / 100));
  return {
    cash: Math.max(0, capacity) - (choice === "cash" ? 0 : amount),
    debt: choice === "debt" ? amount : 0,
    investment: choice === "invest" ? amount : 0,
  };
}
export function longTerm(
  monthly: number,
  years: number,
  returnRate: number,
  fee: number,
  inflation: number,
) {
  const months = years * 12;
  const rate = ((1 + returnRate / 100) * (1 - fee / 100)) ** (1 / 12);
  let value = 0;
  for (let i = 0; i < months; i++) value = value * rate + monthly;
  const nominal = Math.round(value);
  const contributions = monthly * months;
  return {
    contributions,
    nominal,
    gain: nominal - contributions,
    real: Math.round(nominal / (1 + inflation / 100) ** years),
  };
}
