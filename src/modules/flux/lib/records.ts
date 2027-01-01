import { z } from "zod";
import { date, expense, terms } from "./expenses";

export const money = z.int().min(0).max(99999999999);
const name = z.string().trim().min(1).max(100);
const category = name.max(60);
const id = z.string().regex(/^[a-zA-Z0-9:_-]{1,400}$/);
const datedAmount = z.object({ label: name, amount: money, date });
export const schedule = z.object({
  kind: z.literal("schedule"),
  versions: z
    .array(terms)
    .min(1)
    .max(1000)
    .refine(
      (rows) => rows.every((row, i) => i === 0 || row.effective > rows[i - 1].effective),
      "Revisions must have distinct, ordered effective dates.",
    ),
  hidden: z.literal(true).optional(),
});
export const snapshot = z.object({
  schedule: id,
  due: date,
  cut: date.optional(),
  terms,
});
export const movement = z
  .object({
    id,
    amount: money,
    date,
    type: z.enum(["payment", "refund", "reimbursement"]),
    reserve: money,
    correctedFrom: z
      .array(z.object({ amount: money, date, reserve: money }))
      .max(250)
      .optional(),
  })
  .refine((p) => p.reserve <= p.amount && (p.type === "payment" || !p.reserve));
export const settlement = z.object({
  kind: z.literal("settlement"),
  original: snapshot,
  movements: z.array(movement).max(250),
  closed: z.boolean(),
});
export const adjustment = z.object({
  kind: z.literal("adjustment"),
  original: snapshot,
  due: date,
  terms,
  skipped: z.boolean(),
});
const legacyMarker = z.object({
  kind: z.literal("legacyMarker"),
  schedule: id,
  due: date,
  paid: z.boolean(),
  occurrence: id.optional(),
  original: snapshot.optional(),
});
const profile = z.object({
  kind: z.literal("profile"),
  balance: z.int().min(-99999999999).max(99999999999).nullable(),
  asOf: date.nullable(),
  floor: money.nullable(),
  emergency: money,
  complete: z.boolean(),
});
const income = z.object({
  kind: z.literal("income"),
  label: name,
  amount: money,
  date,
  cadence: z.enum(["Monthly", "Once"]),
  anchor: date.optional(),
  confirmed: z.boolean(),
  end: date.optional(),
});
const receipt = datedAmount.extend({
  kind: z.literal("receipt"),
  expected: id.optional(),
  expectedDate: date.optional(),
});
const allowance = z.object({ kind: z.literal("allowance"), category, amount: money, from: date });
const spending = datedAmount.extend({
  kind: z.literal("spending"),
  category,
  type: z.enum(["purchase", "refund", "reimbursement", "cardPurchase", "cardRepayment"]),
});
const reserve = z.object({ kind: z.literal("reserve"), schedule: id, amount: money, asOf: date });
const goal = z.object({
  kind: z.literal("goal"),
  label: name,
  target: money,
  allocated: money,
  asOf: date,
  priority: z.int().min(1).max(1000),
  deadline: date,
  type: z.enum(["Emergency", "Short term", "Long term"]),
});
const transfer = datedAmount.extend({
  kind: z.literal("transfer"),
  target: id,
  direction: z.enum(["deposit", "withdrawal"]),
});
const categoryChange = z.object({
  kind: z.literal("category"),
  label: category,
  merge: id.optional(),
});
const reconciliation = z.object({
  kind: z.literal("reconciliation"),
  opening: z.int().min(-99999999999).max(99999999999),
  closing: z.int().min(-99999999999).max(99999999999),
  note: z.string().max(1000),
});

export const payload = z.discriminatedUnion("kind", [
  schedule,
  settlement,
  adjustment,
  legacyMarker,
  profile,
  income,
  receipt,
  allowance,
  spending,
  reserve,
  goal,
  transfer,
  categoryChange,
  reconciliation,
]);
export type Payload = z.infer<typeof payload>;
export type Data<K extends Payload["kind"]> = Extract<Payload, { kind: K }>;
export const entity = z.object({
  key: id,
  revision: z.int().positive(),
  body: payload.nullable(),
});
export type Entity = z.infer<typeof entity>;
export const ledgerSchema = z.object({
  legacy: z.array(expense),
  entities: z
    .array(entity)
    .refine((rows) => new Set(rows.map((row) => row.key)).size === rows.length),
});
export type Ledger = z.infer<typeof ledgerSchema>;
export const emptyLedger: Ledger = { legacy: [], entities: [] };
export interface Patch {
  key: string;
  revision: number;
  body: Payload | null;
}
export interface Operation {
  id: string;
  label: string;
  changes: Patch[];
}
export const token = () => crypto.randomUUID();
export function entries<K extends Payload["kind"]>(ledger: Ledger, kind: K) {
  return ledger.entities.flatMap(({ key, revision, body }) =>
    body?.kind === kind ? [{ key, revision, body: body as Data<K> }] : [],
  );
}
export const revisionOf = (ledger: Ledger, key: string) =>
  ledger.entities.find((e) => e.key === key)?.revision ?? 0;
export const patch = (ledger: Ledger, key: string, body: Payload | null): Patch => ({
  key,
  revision: revisionOf(ledger, key),
  body,
});
export function mergeEntities(ledger: Ledger, received: Entity[]): Ledger {
  const map = new Map(ledger.entities.map((entry) => [entry.key, entry]));
  for (const entry of received) {
    if ((map.get(entry.key)?.revision ?? 0) <= entry.revision) map.set(entry.key, entry);
  }
  return { ...ledger, entities: [...map.values()] };
}
export function overlay(ledger: Ledger, operation: Operation) {
  if (operation.changes.some((edit) => revisionOf(ledger, edit.key) !== edit.revision))
    return ledger;
  return mergeEntities(
    ledger,
    operation.changes.map((edit) => ({ ...edit, revision: edit.revision + 1 })),
  );
}
