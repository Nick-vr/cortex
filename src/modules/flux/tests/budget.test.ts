import { expect, it } from "vitest";
import {
  budgetCapacity,
  cashForecast,
  flexible,
  forecastRequirements,
  incomeDates,
  monthlyPlan,
  reserveFunding,
  reserveStatus,
} from "../lib/budget";
import { csvPreview, parseCSV } from "../lib/csv";
import {
  type Expense,
  formatCentsInput,
  fullDate,
  shortDate,
  spendingTypeLabel,
  type Terms,
} from "../lib/expenses";
import { bills, monthlyEquivalent } from "../lib/ledger";
import { emptyLedger, type Ledger, type Payload } from "../lib/records";
import { monthlyReview } from "../lib/review";

const term: Terms = {
  name: "Housing",
  amount: 95000,
  category: "Home",
  start: "2026-01-03",
  payment: "2026-01-03",
  effective: "2026-01-03",
  recurrence: "Monthly",
  end: "",
  notes: "",
  archived: false,
};
function ledger(legacy: Expense[] = [], items: [string, Payload][] = []): Ledger {
  return { legacy, entities: items.map(([key, body]) => ({ key, body, revision: 1 })) };
}
const profile = {
  kind: "profile",
  balance: 10000,
  floor: 5000,
  complete: true,
  asOf: "2026-01-01",
  emergency: 0,
} as const;
const income = {
  kind: "income",
  label: "Pay",
  cadence: "Monthly",
  confirmed: true,
  date: "2026-01-20",
  amount: 275000,
} as const;

it("matches the normalized fixture and yearly/quarterly equivalents", () => {
  const values = [
    term,
    { ...term, amount: 16500 },
    { ...term, amount: 72000, recurrence: "Yearly" as const },
    { ...term, amount: 10500, recurrence: "Quarterly" as const },
  ].map(monthlyEquivalent);
  expect(values.reduce((sum, n) => sum + n, 0)).toBe(121000);
  expect(budgetCapacity(275000, 111500, 57000, 10000, 9500)).toMatchObject({
    costs: 188000,
    capacity: 87000,
  });
});
it("funds an annual bill across confirmed paydays and surfaces a gap with no dates", () => {
  const paydays = ["2026-01-20", "2026-02-20", "2026-03-20"];
  expect(reserveFunding(72000, 12000, paydays, "2026-04-04")).toMatchObject({
    gap: 60000,
    perPayday: 20000,
    dueNow: 0,
  });
  expect(reserveFunding(72000, 12000, paydays, "2026-01-20")).toMatchObject({
    gap: 60000,
    perPayday: 0,
    dueNow: 60000,
  });
});
it("counts the full annual debit in cash flow and only the unfunded reserve draw against spendable cash", () => {
  const bill = {
    ...term,
    name: "Insurance",
    amount: 72000,
    recurrence: "Yearly" as const,
    payment: "2026-04-04",
  };
  const data = ledger(
    [{ id: "annual", versions: [bill] }],
    [
      ["profile", profile],
      ["income", income],
      [
        "reserve:annual",
        { kind: "reserve", schedule: "annual", amount: 12000, asOf: "2026-01-01" },
      ],
    ],
  );
  const flow = cashForecast(data, "2026-01-02");
  expect(flow?.points.find((r) => r.kind === "bill")).toMatchObject({
    gross: -72000,
    amount: 0,
    protected: 72000,
  });
  expect(monthlyPlan(data, "2026-01", "2026-01-02")).toMatchObject({ funding: 20000 });
  const booked = ledger(data.legacy, [
    ...data.entities.flatMap(({ key, body }) => (body ? [[key, body] as [string, Payload]] : [])),
    [
      "p:annual:0",
      {
        kind: "settlement",
        closed: true,
        original: { schedule: "annual", due: "2026-04-04", terms: bill },
        movements: [
          { id: "entry", amount: 12000, reserve: 12000, date: "2026-04-03", type: "payment" },
        ],
      },
    ],
  ]);
  expect(reserveStatus(booked, "2026-04-04")[0].balance).toBe(0);
});
it("shows a cash shortfall before payday despite a positive closing balance", () => {
  const data = ledger(
    [{ id: "rent", versions: [term] }],
    [
      ["profile", profile],
      ["income", income],
    ],
  );
  const forecast = cashForecast(data, "2026-01-02");
  expect(forecast?.nextLow).toMatchObject({ date: "2026-01-03", balance: -85000 });
  expect(forecast?.months[0].closing).toBe(190000);
  expect(forecast?.available).toBe(0);
  expect(cashForecast(emptyLedger, "2026-01-02")).toBeNull();
});
it("consumes grocery limits once, separates refunds and does not double count card repayment", () => {
  const data = ledger(
    [],
    [
      ["grocery", { kind: "allowance", category: "Food", amount: 30000, from: "2026-01-01" }],
      [
        "charge",
        {
          kind: "spending",
          label: "Shop",
          category: "food",
          type: "cardPurchase",
          date: "2026-03-05",
          amount: 9500,
        },
      ],
      [
        "card",
        {
          kind: "spending",
          label: "Card",
          category: "Food",
          type: "cardRepayment",
          date: "2026-03-10",
          amount: 9500,
        },
      ],
    ],
  );
  expect(flexible(data, "2026-03")).toMatchObject({ left: 20500, spent: 9500, overrun: 0 });
  data.entities.push({
    key: "credit",
    revision: 1,
    body: {
      kind: "spending",
      label: "Credit",
      category: "Food",
      date: "2026-03-12",
      type: "refund",
      amount: 500,
    },
  });
  expect(flexible(data, "2026-03")).toMatchObject({ left: 21000, refunds: 500, spent: 9000 });
});
it("handles an explicitly zero income and a 53-debit calendar year", () => {
  const data = ledger(
    [
      {
        id: "weekly",
        versions: [
          {
            ...term,
            start: "2026-01-01",
            payment: "2026-01-01",
            effective: "2026-01-01",
            recurrence: "Weekly",
          },
        ],
      },
    ],
    [
      ["profile", profile],
      ["income", { ...income, amount: 0 }],
    ],
  );
  expect(incomeDates(data, "2026-01-01", "2026-01-31")).toHaveLength(1);
  expect(bills(data, "2026-01-01", "2026-12-31", "2026-01-01")).toHaveLength(53);
  expect(monthlyPlan(data, "2026-01", "2026-01-01").capacity).toBe(-475000);
});
it("accepts quoted Belgian CSV and flags existing and in-file duplicates", () => {
  const data = ledger([{ id: "rent", versions: [term] }]);
  const [, ...rows] = parseCSV(
    'name;category;amount;payment;recurrence\r\n"Housing";Home;950,00;2026-03-03;Monthly\r\n"Water; local";Home;1.234,56;2026-03-05;Quarterly\r\n"Water; local";Home;1.234,56;2026-03-05;Quarterly',
  );
  const preview = csvPreview(data, rows, {
    name: 0,
    category: 1,
    amount: 2,
    payment: 3,
    recurrence: 4,
    end: -1,
    interval: -1,
    notes: -1,
  });
  expect(preview.map(({ duplicate }) => duplicate)).toEqual([true, false, true]);
  expect(preview[1].terms?.amount).toBe(123456);
});

it("books automatic bills in cash forecast and monthly review on their due date", () => {
  const autoRent = { ...term, automatic: true, payment: "2026-01-03", start: "2026-01-03" };
  const data = ledger(
    [],
    [
      ["profile", { ...profile, balance: 200000 }],
      ["income", income],
      ["rent", { kind: "schedule", versions: [autoRent] }],
    ],
  );
  // Before due date (Jan 2): not booked yet, forecast still expects the Jan 3 debit.
  expect(monthlyReview(data, "2026-01", "2026-01-02")).toMatchObject({
    planned: 95000,
    booked: 0,
  });
  expect(cashForecast(data, "2026-01-02")?.balance).toBe(200000);
  // On due date (Jan 3): automatically paid and deducted once from spendable balance.
  expect(monthlyReview(data, "2026-01", "2026-01-03")).toMatchObject({
    planned: 95000,
    booked: 95000,
  });
  expect(cashForecast(data, "2026-01-03")?.balance).toBe(105000);
});

it("reports exact missing forecast requirements and formats Belgian dates and amounts", () => {
  expect(forecastRequirements(emptyLedger, "2026-03-16")).toMatchObject({
    ready: false,
    missing: ["Set spendable balance", "Set minimum cash floor", "Add confirmed monthly income"],
  });
  const partial = ledger([], [["profile", { ...profile, complete: false }]]);
  expect(forecastRequirements(partial, "2026-03-16").missing).toEqual([
    "Add confirmed monthly income",
  ]);
  const ready = ledger(
    [],
    [
      ["profile", { ...profile, complete: false }],
      ["income", income],
    ],
  );
  expect(forecastRequirements(ready, "2026-03-16").ready).toBe(true);
  expect(cashForecast(ready, "2026-03-16")).not.toBeNull();
  expect(shortDate("2026-03-16")).toBe("16/03");
  expect(fullDate("2026-03-16")).toBe("16 Mar 2026");
  expect(formatCentsInput(7999)).toBe("79,99");
  expect(spendingTypeLabel("cardPurchase")).toBe("Credit card");
});
