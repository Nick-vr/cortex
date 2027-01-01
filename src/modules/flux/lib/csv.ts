import { parseCents, terms } from "./expenses";
import { schedules } from "./ledger";
import type { Ledger } from "./records";

export function parseCSV(raw: string) {
  const source = raw.replace(/^\uFEFF/, "");
  const header = source.split(/\r?\n/, 1)[0].replace(/"(?:[^"]|"")*"/g, "");
  const separator = header.includes(";") ? ";" : ",";
  const table: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  if (source.length > 200000) throw Error("Choose a CSV smaller than 200 KB.");
  function push() {
    row.push(cell.trim());
    cell = "";
    closed = false;
  }
  function finish() {
    push();
    if (row.some(Boolean)) table.push(row);
    row = [];
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += char;
        i++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else cell += char;
    } else if (char === separator) push();
    else if (char === "\n" || char === "\r") {
      finish();
      if (char === "\r" && source[i + 1] === "\n") i++;
    } else if (char === '"' && !cell && !closed) quoted = true;
    else if (!closed && char !== '"') cell += char;
    else if (!/\s/.test(char)) throw Error("Check quotation marks in the CSV.");
  }
  if (quoted) throw Error("A quoted CSV field is incomplete.");
  finish();
  if (table.length < 2 || table.length > 151)
    throw Error("Include a header and 1–150 rows per file.");
  if (table.some((row) => row.length !== table[0].length))
    throw Error("Each row must match the number of columns in the header.");
  return table;
}
export const columns = [
  "name",
  "amount",
  "category",
  "recurrence",
  "payment",
  "end",
  "interval",
  "notes",
] as const;
export type Mapping = Record<(typeof columns)[number], number>;
function signature(
  name: string,
  category: string,
  amount: number,
  recurrence: string,
  payment: string,
  interval = 1,
) {
  const anchor =
    recurrence === "Weekly"
      ? new Date(payment).getUTCDay()
      : recurrence === "Monthly" && interval === 1
        ? payment.slice(-2)
        : recurrence === "Once"
          ? payment
          : payment.slice(5);
  return JSON.stringify([
    name.trim().toLowerCase(),
    category.trim().toLowerCase(),
    amount,
    recurrence,
    anchor,
    interval,
  ]);
}
export function csvPreview(data: Ledger, rows: string[][], mapping: Mapping) {
  const existing = new Set(
    schedules(data).flatMap((e) =>
      e.versions.map((v) =>
        signature(v.name, v.category, v.amount, v.recurrence, v.payment, v.interval),
      ),
    ),
  );
  const required = columns.slice(0, 5).map((field) => mapping[field]);
  if (required.some((i) => i < 0) || new Set(required).size !== required.length)
    throw Error("Map a different column to name, amount, category, recurrence and first due date.");
  return rows.map((row, i) => {
    const field = (name: keyof Mapping) => row[mapping[name]] ?? "";
    const payment = field("payment");
    const recurrence = field("recurrence").toLowerCase();
    const result = terms.safeParse({
      name: field("name"),
      amount: parseCents(field("amount")),
      category: field("category"),
      recurrence: recurrence.charAt(0).toUpperCase() + recurrence.slice(1),
      start: payment,
      payment,
      effective: payment,
      end: field("end"),
      notes: field("notes"),
      archived: false,
      interval: field("interval") ? Number(field("interval")) : undefined,
    });
    if (!result.success)
      return {
        line: i + 2,
        name: field("name"),
        error: "Check amount, ISO due date and recurrence.",
      };
    const v = result.data;
    const key = signature(v.name, v.category, v.amount, v.recurrence, v.payment, v.interval);
    const duplicate = existing.has(key);
    existing.add(key);
    return { line: i + 2, name: v.name, terms: v, duplicate };
  });
}
