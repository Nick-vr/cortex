import { expect, it } from "vitest";
import {
  cents,
  type Expense,
  payments,
  revise,
  summary,
  type Terms,
  terms,
  togglePaid,
} from "../lib/expenses";

const item: Terms = {
  effective: "2024-01-01",
  start: "2024-01-01",
  payment: "2024-01-31",
  amount: 1250,
  category: "Home",
  name: "Water",
  notes: "",
  archived: false,
  end: "",
  recurrence: "Monthly",
};
const make = (patch: Partial<Terms> = {}): Expense => ({
  id: "a",
  versions: [{ ...item, ...patch }],
});
it("clamps the original day independently each month", () => {
  for (const expected of ["2024-02-29", "2024-03-31", "2024-04-30", "2025-02-28"])
    expect(payments([make()], expected.slice(0, 7))[0].due).toBe(expected);
});
it("handles leap anniversaries and quarters", () => {
  const yearly = make({ recurrence: "Yearly", payment: "2024-02-29" });
  expect(payments([yearly], "2025-02")[0].due).toBe("2025-02-28");
  expect(payments([yearly], "2028-02")[0].due).toBe("2028-02-29");
  const q = make({ recurrence: "Quarterly" });
  expect(payments([q], "2024-03")).toHaveLength(0);
  expect(payments([q], "2024-04")[0].due).toBe("2024-04-30");
});
it("keeps history and avoids double counting through weekly price changes and archive", () => {
  const weekly = { ...item, recurrence: "Weekly" as const, payment: "2024-01-01" };
  const revised = revise(make(weekly), { ...weekly, amount: 2000, effective: "2024-01-15" });
  expect(payments([revised], "2024-01").map((p) => p.amount)).toEqual([
    1250, 1250, 2000, 2000, 2000,
  ]);
  const archived = revise(revised, { ...weekly, effective: "2024-02-01", archived: true });
  expect(summary([archived], "2024-02")).toMatchObject({ total: 0, annual: 0, previous: 8500 });
});
it("splits payments due from estimates and includes the end date", () => {
  const list = [
    make({ recurrence: "Once" }),
    make({ recurrence: "Yearly" }),
    make({ end: "2024-01-31" }),
  ];
  expect(summary(list, "2024-01")).toMatchObject({
    total: 3750,
    recurring: 2500,
    once: 1250,
    annual: 16250,
  });
  expect(summary(list, "2024-02")).toMatchObject({ total: 0, annual: 1250, monthly: 104 });
});
it("validates cents and dates", () => {
  expect(cents("12,3")).toBe(1230);
  expect(cents("0.01")).toBe(1);
  for (const x of ["9,123", "-3", "1.2.3", "e5", ""]) expect(cents(x)).toBe(0);
  expect(terms.safeParse({ ...item, end: "2024-01-30" }).success).toBe(false);
});

it("tracks paid occurrences independently through revisions", () => {
  const paid = togglePaid(make(), "2024-02-29");
  const revised = revise(paid, { ...item, amount: 1500, effective: "2024-03-01" });
  expect(summary([revised], "2024-02")).toMatchObject({ paid: 1250, total: 1250 });
  expect(summary([revised], "2024-03")).toMatchObject({ paid: 0, total: 1500 });
  expect(summary([togglePaid(revised, "2024-02-29")], "2024-02").paid).toBe(0);
});
