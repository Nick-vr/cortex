import { expect, it } from "vitest";
import { cashForecast } from "../lib/budget";
import {
  allocateResidual,
  goalPlan,
  goalRequirement,
  longTerm,
  scenarioLedger,
  sustainableMonthly,
} from "../lib/planning";
import type { Ledger } from "../lib/records";
import { csvExport, jsonExport, monthlyReview, verifyRestore } from "../lib/review";

const now = "2026-03-01";
const ledger: Ledger = {
  legacy: [],
  entities: [
    {
      key: "pay",
      revision: 1,
      body: {
        kind: "income",
        label: "Pay",
        cadence: "Monthly",
        confirmed: true,
        date: "2026-03-14",
        amount: 275000,
      },
    },
    {
      key: "goal",
      revision: 1,
      body: {
        kind: "goal",
        label: "Example goal",
        target: 600000,
        allocated: 420000,
        priority: 1,
        asOf: "2026-02-28",
        deadline: "2026-08-14",
        type: "Short term",
      },
    },
    {
      key: "profile",
      revision: 1,
      body: {
        kind: "profile",
        balance: 70000,
        asOf: "2026-02-28",
        floor: 50000,
        emergency: 0,
        complete: true,
      },
    },
  ],
};
it("applies the six-payday example and splits residual only after priorities", () => {
  const result = goalPlan(ledger, now, 87000);
  expect(result.goals[0]).toMatchObject({
    dates: 6,
    monthly: 30000,
    affordable: 30000,
    finish: "2026-08-14",
    shortfall: 0,
  });
  expect(result.residual).toBe(57000);
  expect(allocateResidual(result.residual, 57000, 50, "invest")).toEqual({
    cash: 28500,
    debt: 0,
    investment: 28500,
  });
});
it("caps the final transfer, shares capacity once and handles overdue or funded goals", () => {
  expect(goalRequirement(100, 0, ["2026-04-01", "2026-05-01", "2026-06-01"])).toEqual({
    remaining: 100,
    monthly: 34,
  });
  expect(goalRequirement(100, 150, [])).toEqual({ remaining: 0, monthly: 0 });
  const base = ledger.entities[1].body;
  if (base?.kind !== "goal") throw Error("Missing test goal");
  const shared: Ledger = {
    ...ledger,
    entities: [
      ...ledger.entities,
      {
        key: "next",
        revision: 1,
        body: { ...base, target: 100, allocated: 0, priority: 2, deadline: "2026-02-28" },
      },
    ],
  };
  const result = goalPlan(shared, now, 30034);
  expect(result.goals[1]).toMatchObject({
    affordable: 34,
    overdue: true,
    monthly: null,
    finish: "2026-05-14",
  });
  expect(
    result.flows.filter((f) => f.label === "Example goal").reduce((sum, f) => sum - f.amount, 0),
  ).toBe(180100);
  expect(goalPlan(shared, now, -400).monthlyAffordable).toBe(0);
});
it("isolates forecasts, floors allocations and separates contributions from hypothetical losses", () => {
  const original = JSON.stringify(ledger);
  const scenario = scenarioLedger(ledger, {
    kind: "loss",
    amount: 0,
    monthly: 0,
    date: now,
    income: "pay",
    cancel: [],
    delayDays: 7,
  });
  expect(scenario.entities.find((e) => e.key === "scenario:income")?.body).toMatchObject({
    amount: 0,
  });
  expect(JSON.stringify(ledger)).toBe(original);
  const forecast = cashForecast(scenario, now, [
    { kind: "bill", date: "2026-03-02", label: "Unexpected bill", amount: -90000 },
  ]);
  expect(forecast?.runsOut).toBe("2026-03-02");
  if (!forecast) throw Error("Expected forecast");
  expect(sustainableMonthly(forecast, ["2026-03-14"])).toBe(0);
  expect(allocateResidual(-100, 15000, 50, "invest").investment).toBe(0);
  expect(longTerm(15000, 2, -10, 1, 2)).toMatchObject({ contributions: 360000 });
  expect(longTerm(15000, 2, -10, 1, 2).gain).toBeLessThan(0);
});
it("reconciles by booked date and verifies private export without applying anything", () => {
  const data: Ledger = {
    ...ledger,
    entities: [
      ...ledger.entities,
      {
        key: "receipt",
        revision: 1,
        body: { kind: "receipt", label: "Pay", date: "2026-03-15", amount: 275000 },
      },
      {
        key: "transfer",
        revision: 1,
        body: {
          kind: "transfer",
          label: "Goal",
          date: "2026-03-16",
          target: "goal",
          amount: 30000,
          direction: "deposit",
        },
      },
      {
        key: "reconcile:2026-03",
        revision: 1,
        body: { kind: "reconciliation", opening: 70000, closing: 314500, note: "Check fees" },
      },
      {
        key: "spend",
        revision: 1,
        body: {
          kind: "spending",
          label: "=formula",
          category: "Food",
          date: "2026-04-01",
          type: "purchase",
          amount: 1000,
        },
      },
    ],
  };
  expect(monthlyReview(data, "2026-03", now)).toMatchObject({
    closing: 315000,
    difference: -500,
    netSavings: 30000,
    rate: 30000 / 275000,
  });
  expect(verifyRestore(jsonExport(data, 0))).toMatchObject({ goals: 1, entries: 7, warnings: [] });
  expect(csvExport(data)).toContain('"\'=formula"');
  expect(() =>
    verifyRestore(jsonExport(data, 0).replace('"version": 1', '"version": 2')),
  ).toThrow();
});
