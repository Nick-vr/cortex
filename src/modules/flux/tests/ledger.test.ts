import { expect, it } from "vitest";
import { cents, type Terms, today } from "../lib/expenses";
import {
  actionBills,
  bills,
  categoryCatalog,
  fromBill,
  legacyConfirmations,
  slots,
} from "../lib/ledger";
import { legacyPatches } from "../lib/legacy";
import { type Ledger, overlay, patch } from "../lib/records";

const term: Terms = {
  name: "Rail pass",
  category: "Transport",
  amount: 7999,
  recurrence: "Monthly",
  start: "2026-01-15",
  payment: "2026-01-15",
  end: "",
  notes: "",
  effective: "2026-01-15",
  archived: false,
};
const day = "2026-03-16";
const original = { id: "rail", versions: [term], paidDates: [] as string[] };
const data: Ledger = { legacy: [original], entities: [] };
const march = (ledger: Ledger) => bills(ledger, "2026-03-01", "2026-03-31", day);
it.each(["2026-03-12", "2026-03-19", "2026-04-04"])(
  "moves a series from its original occurrence to %s once",
  (due) => {
    const versions = fromBill(original, "2026-03-15", term, due, "2026-03-15");
    const changed = overlay(data, {
      id: "edit",
      label: "Edit",
      changes: [patch(data, "rail", { kind: "schedule", versions })],
    });
    const rows = bills(changed, "2026-03-01", "2026-04-10", day);
    expect(rows.map((row) => [row.id, row.due, row.terms.amount])).toEqual([["rail:2", due, 7999]]);
  },
);
it("uses the chosen occurrence as the anchor when changing to Once", () => {
  const versions = fromBill(
    original,
    "2026-03-15",
    { ...term, recurrence: "Once" },
    "2026-03-15",
    "2026-03-15",
  );
  const rows = slots({ ...original, versions }, "2026-03-01", "2026-12-31");
  expect(rows.map(({ id, due }) => [id, due])).toEqual([["rail:2", "2026-03-15"]]);
});
it("keeps an independent posted amount and booked date through move, price edit and archive", () => {
  const rent = { ...term, name: "Rent", amount: 95000, payment: "2026-01-03", start: "2026-01-03" };
  const item = { ...original, versions: [{ ...rent, effective: "2026-01-03" }] };
  const ledger = { ...data, legacy: [item] };
  const row = march(ledger)[0];
  const versions = fromBill(item, row.due, { ...rent, amount: 100000 }, "2026-03-07", row.due);
  const changes = [
    patch(ledger, "rail", {
      kind: "schedule",
      versions: [...versions, { ...rent, effective: "2026-04-07", archived: true }],
    }),
    patch(ledger, `p:${row.id}`, {
      kind: "settlement",
      original: row,
      closed: true,
      movements: [{ id: "booked", date: "2026-02-27", amount: 95000, reserve: 0, type: "payment" }],
    }),
  ];
  for (const order of [changes, changes.toReversed()]) {
    const updated = order.reduce<Ledger>(
      (l, change) => overlay(l, { id: "op", label: "", changes: [change] }),
      ledger,
    );
    expect(march(updated)).toMatchObject([
      { due: "2026-03-03", booked: 95000, remaining: 0, status: "Paid" },
    ]);
  }
});
it("keeps a legacy marker inferred, preserves an unmatched date and converts an old queued patch narrowly", () => {
  const before = { ...original, paidDates: ["2026-02-15", "2026-02-17"] };
  const item = {
    ...before,
    versions: [...before.versions, { ...term, amount: 9000, effective: "2026-04-01" }],
  };
  const ledger = { ...data, legacy: [item] };
  const change = {
    id: "rail",
    value: { ...before, paidDates: [...before.paidDates, "2026-03-15"] },
  };
  const patches = legacyPatches(ledger, change, [before], day);
  expect(patches.map(({ key }) => key)).toEqual(["l:rail:2026-03-15"]);
  const updated = overlay(ledger, { id: "legacy", label: "", changes: patches });
  expect(march(updated)[0]).toMatchObject({ legacy: true, booked: 0, remaining: 0 });
  expect(legacyConfirmations(updated).unmatched).toEqual([
    { schedule: "rail", name: "Rail pass", due: "2026-02-17" },
  ]);
  expect(bills(updated, "2026-04-01", "2026-04-30", day)[0].terms.amount).toBe(9000);
  expect(bills(updated, "2026-02-01", "2026-02-28", day)[0].legacy).toBe(true);
});
it("carries overdue months into actions independently of new bills", () => {
  expect(actionBills(data, day, "2026-03-31").map((row) => row.status)).toEqual([
    "Overdue",
    "Overdue",
    "Overdue",
  ]);
  expect(march(data)).toHaveLength(1);
});
it("groups case-insensitively and accepts Belgian amounts and Brussels dates", () => {
  expect([...categoryCatalog(data, ["Food", "food", "FOOD"]).values()]).toEqual(["Food"]);
  expect(cents("1.234,56")).toBe(123456);
  expect(cents("1 234,56")).toBe(123456);
  expect(today(new Date("2026-03-28T23:30:00Z"))).toBe("2026-03-29");
});

it("keeps a moved first bill in overdue actions and advances every N weeks and months", () => {
  const first = {
    ...original,
    versions: [{ ...term, start: "2026-03-15", payment: "2026-03-15", effective: "2026-03-15" }],
  };
  const versions = fromBill(first, "2026-03-15", first.versions[0], "2026-03-12", "2026-03-15");
  const changed: Ledger = { ...data, legacy: [{ ...first, versions }] };
  expect(actionBills(changed, day, day).map((b) => b.due)).toEqual(["2026-03-12"]);
  const weekly = {
    ...original,
    versions: [{ ...term, recurrence: "Weekly" as const, interval: 2 }],
  };
  expect(slots(weekly, "2026-03-01", "2026-03-31").map((b) => b.due)).toEqual([
    "2026-03-12",
    "2026-03-26",
  ]);
  const monthly = {
    ...original,
    versions: [{ ...term, recurrence: "Monthly" as const, interval: 2 }],
  };
  expect(slots(monthly, "2026-02-01", "2026-04-30").map((b) => b.due)).toEqual(["2026-03-15"]);
});

it("replaces a single occurrence across months and distinguishes split payment from a lower settlement", () => {
  const row = march(data)[0];
  const move = patch(data, `a:${row.id}`, {
    kind: "adjustment",
    original: row,
    due: "2026-04-04",
    terms: term,
    skipped: false,
  });
  const moved = overlay(data, { id: "move", label: "Move", changes: [move] });
  expect(march(moved)).toHaveLength(0);
  const april = bills(moved, "2026-04-01", "2026-04-30", day);
  expect(april.map((b) => b.due)).toEqual(["2026-04-04", "2026-04-15"]);
  const original = april[0];
  const settlement = {
    kind: "settlement" as const,
    original,
    closed: false,
    movements: [
      { id: "one", amount: 3100, date: "2026-03-22", reserve: 0, type: "payment" as const },
      { id: "two", amount: 2900, date: "2026-04-12", reserve: 0, type: "payment" as const },
      { id: "refund", amount: 100, date: "2026-04-13", reserve: 0, type: "refund" as const },
    ],
  };
  const key = `p:${row.id}`;
  const split = overlay(moved, {
    id: "split",
    label: "Split",
    changes: [patch(moved, key, settlement)],
  });
  expect(bills(split, "2026-04-01", "2026-04-30", day)[0]).toMatchObject({
    booked: 5900,
    remaining: 2099,
  });
  const closed = overlay(split, {
    id: "close",
    label: "Close",
    changes: [patch(split, key, { ...settlement, closed: true })],
  });
  expect(bills(closed, "2026-04-01", "2026-04-30", day)[0]).toMatchObject({
    booked: 5900,
    remaining: 0,
    status: "Settled",
  });
});

it("replays a legacy paid marker against the original slot after a concurrent reschedule", () => {
  const versions = fromBill(original, "2026-03-15", term, "2026-04-04", "2026-03-15");
  const remote = overlay(data, {
    id: "move",
    label: "Move",
    changes: [patch(data, "rail", { kind: "schedule", versions })],
  });
  const changes = legacyPatches(
    remote,
    { id: "rail", value: { ...original, paidDates: ["2026-03-15"] } },
    [original],
    day,
  );
  const settled = overlay(remote, { id: "paid", label: "Legacy confirmation", changes });
  expect(march(settled)).toMatchObject([{ id: "rail:2", status: "Paid", legacy: true, booked: 0 }]);
  expect(bills(settled, "2026-04-01", "2026-04-10", day)).toHaveLength(0);
});

it("marks automatic bills paid on and after their due date while keeping future dates upcoming", () => {
  const auto = { ...term, automatic: true };
  const autoLedger: Ledger = {
    legacy: [],
    entities: [{ key: "auto-rail", revision: 1, body: { kind: "schedule", versions: [auto] } }],
  };
  expect(bills(autoLedger, "2026-03-01", "2026-03-31", "2026-03-14")).toMatchObject([
    { due: "2026-03-15", status: "Upcoming", autoPaid: false, booked: 0, remaining: 7999 },
  ]);
  expect(bills(autoLedger, "2026-03-01", "2026-03-31", "2026-03-15")).toMatchObject([
    { due: "2026-03-15", status: "Paid", autoPaid: true, booked: 7999, remaining: 0 },
  ]);
  expect(actionBills(autoLedger, "2026-03-16", "2026-03-31")).toHaveLength(0);
  const skipped = overlay(autoLedger, {
    id: "skip",
    label: "Skip",
    changes: [
      patch(autoLedger, "a:auto-rail:2", {
        kind: "adjustment",
        original: { schedule: "auto-rail", due: "2026-03-15", terms: auto },
        due: "2026-03-15",
        terms: auto,
        skipped: true,
      }),
    ],
  });
  expect(bills(skipped, "2026-03-01", "2026-03-31", "2026-03-16")).toMatchObject([
    { due: "2026-03-15", status: "Skipped", autoPaid: false, booked: 0, remaining: 0 },
  ]);
});
