import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import type { Terms } from "../lib/expenses";
import type { Entity, Operation } from "../lib/records";

class RecordFixture {
  fields = new Map<string, unknown>();
  constructor(readonly collection: string) {}
  set(key: string, value: unknown) {
    this.fields.set(key, value);
  }
  getInt(key: string) {
    return Number(this.fields.get(key));
  }
  getString(key: string) {
    return JSON.stringify(this.fields.get(key));
  }
}
interface FixtureApp {
  runInTransaction: (run: (tx: FixtureApp) => void) => void;
  findCollectionByNameOrId: (name: string) => string;
  findRecordsByFilter: (
    collection: string,
    filter: string,
    sort: string,
    limit: number,
    offset: number,
    params: { owner: string; key: string },
  ) => (RecordFixture | undefined)[];
  save: (row: RecordFixture) => void;
}
function server() {
  const saved = new Map<string, RecordFixture>();
  const app: FixtureApp = {
    runInTransaction: (run: (tx: FixtureApp) => void): void => run(app),
    findCollectionByNameOrId: (name: string) => name,
    findRecordsByFilter: (collection, _filter, _sort, _limit, _offset, params) => {
      if (collection === "flux_expenses" && params.key === "utility")
        return [new RecordFixture(collection)];
      return [saved.get(`${collection}/${params.owner}/${params.key}`)].filter(Boolean);
    },
    save: (row: RecordFixture) => {
      saved.set(`${row.collection}/${row.fields.get("owner")}/${row.fields.get("key")}`, row);
    },
  };
  const module: {
    exports: {
      apply: (
        app: unknown,
        owner: string,
        op: Omit<Operation, "label">,
      ) => { status: number; entries?: Entity[] };
    };
  } = { exports: null as never };
  runInNewContext(
    readFileSync(new URL("../../../../pocketbase/pb_hooks/lib/flux.js", import.meta.url), "utf8"),
    {
      module,
      Record: RecordFixture,
    },
  );
  return (operation: Omit<Operation, "label">, owner = "owner") =>
    module.exports.apply(app, owner, operation);
}
const term: Terms = {
  name: "Utilities",
  start: "2026-01-15",
  payment: "2026-01-15",
  effective: "2026-01-15",
  recurrence: "Monthly",
  category: "Home",
  end: "",
  notes: "",
  amount: 7999,
  archived: false,
};
const price = {
  id: "price",
  changes: [
    {
      key: "utility",
      revision: 0,
      body: {
        kind: "schedule" as const,
        versions: [term, { ...term, effective: "2026-04-15", amount: 9000 }],
      },
    },
  ],
};
const paid = {
  id: "paid",
  changes: [
    {
      key: "p:utility:2",
      revision: 0,
      body: {
        kind: "settlement" as const,
        closed: true,
        original: { schedule: "utility", due: "2026-03-15", terms: term },
        movements: [
          { id: "actual", date: "2026-03-18", amount: 7999, reserve: 0, type: "payment" as const },
        ],
      },
    },
  ],
};
it("merges independent offline edits in both replay orders and handles a lost response", () => {
  for (const order of [
    [price, paid],
    [paid, price],
  ]) {
    const apply = server();
    const results = order.map((op) => apply(op));
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(order.map((op) => apply(op))).toEqual(results);
  }
});
it("rejects a stale change atomically while accepting unrelated upcoming changes", () => {
  const apply = server();
  expect(apply(price).status).toBe(200);
  expect(apply({ id: "stale", changes: [...paid.changes, ...price.changes] }).status).toBe(409);
  expect(apply(paid).status).toBe(200);
  expect(apply({ id: "different", changes: price.changes }, "other").status).toBe(200);
  expect(apply({ id: "paid", changes: price.changes }).status).toBe(409);
});
