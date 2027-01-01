import { type FormEvent, useState } from "react";
import { Button } from "@/shared/ui/button";
import { endOf, parseCents, today } from "../lib/expenses";
import { categoryId, schedules } from "../lib/ledger";
import { type Data, entries, type Payload, patch, payload, token } from "../lib/records";
import { useLedger } from "../pages/Layout";
import { Sheet } from "./Sheet";

export type FormKind =
  | "profile"
  | "income"
  | "receipt"
  | "allowance"
  | "spending"
  | "reserve"
  | "goal"
  | "transfer"
  | "reconciliation";
export interface FormRequest {
  kind: FormKind;
  key?: string;
  initial?: Partial<Payload>;
}

const titles = {
  profile: "Balance and cash floor",
  income: "Income source",
  receipt: "Record income received",
  allowance: "Flexible allowance",
  spending: "Record spending",
  reserve: "Bill reserve",
  goal: "Savings goal",
  transfer: "Record a transfer",
  reconciliation: "Reconcile this month",
};
export function BudgetForm({ request, close }: { request: FormRequest; close: () => void }) {
  const { data: current, submit, month, date } = useLedger();
  const [data] = useState(current);
  const { kind } = request;
  const last = data.entities.find(({ key }) => key === request.key)?.body;
  const initial = { ...last, ...request.initial };
  const get = <K extends FormKind>(k: K) => initial as Partial<Data<K>> & { kind?: K | typeof k };
  const [cadence, setCadence] = useState(get("income").cadence ?? "Monthly");
  const [confirmed, setConfirmed] = useState(get("income").confirmed ?? true);
  const [error, setError] = useState("");
  const [transferTarget, setTarget] = useState(get("transfer").target ?? "");
  const goals = entries(data, "goal");
  const reserves = entries(data, "reserve");
  const items = schedules(data);
  const localDate = today();
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const money = (key: string) => parseCents(value(key));
    const signed = (key: string) => {
      const positive = parseCents(value(key).replace(/^-/, ""));
      return positive === undefined ? undefined : value(key).startsWith("-") ? -positive : positive;
    };
    const optionalBalance = value("balance") ? signed("balance") : null;
    const label = value("label");
    const amount = money("amount");
    const date = value("date");
    let key = request.key ?? token();
    let candidate: unknown;
    switch (kind) {
      case "profile":
        key = "profile";
        candidate = {
          kind,
          balance: optionalBalance,
          asOf: value("asOf") || null,
          floor: value("floor") ? money("floor") : null,
          emergency: money("emergency"),
          complete: form.has("complete"),
        };
        break;
      case "income":
        candidate = {
          kind,
          label,
          amount,
          date,
          cadence: value("cadence"),
          confirmed: form.has("confirmed"),
          end: value("end") || undefined,
        };
        break;
      case "receipt":
        if (get("receipt").expected && get("receipt").expectedDate)
          key = `received:${get("receipt").expected}:${get("receipt").expectedDate}`;
        candidate = {
          kind,
          label,
          amount,
          date,
          expected: get("receipt").expected,
          expectedDate: get("receipt").expectedDate,
        };
        break;
      case "allowance": {
        const category = value("category");
        key = `allowance:${categoryId(category).slice(2)}:${month}`;
        candidate = { kind, category, amount, from: `${month}-01` };
        break;
      }
      case "spending":
        candidate = { kind, label, amount, date, category: value("category"), type: value("type") };
        break;
      case "reserve":
        key = `reserve:${value("schedule")}`;
        candidate = { kind, schedule: value("schedule"), amount, asOf: value("asOf") };
        break;
      case "goal":
        candidate = {
          kind,
          label,
          target: money("target"),
          allocated: money("allocated"),
          asOf: value("asOf"),
          priority: Number(value("priority")),
          deadline: value("deadline"),
          type: value("type"),
        };
        break;
      case "transfer":
        candidate = {
          kind,
          label,
          amount,
          date,
          target: value("target"),
          direction: value("direction"),
        };
        break;
      case "reconciliation":
        key = `reconcile:${month}`;
        candidate = {
          kind,
          opening: signed("opening"),
          closing: signed("closing"),
          note: value("note"),
        };
        break;
    }
    const result = payload.safeParse(candidate);
    if (!result.success) {
      setError("Check the required fields. Enter EUR amounts like 1.234,56 and use valid dates.");
      return;
    }
    if (result.data.kind === "income" && result.data.end && result.data.end < result.data.date) {
      setError("The last income date must follow the first date.");
      return;
    }
    if (["receipt", "spending", "transfer"].includes(kind) && !amount) {
      setError("Enter a positive amount.");
      return;
    }
    submit({ id: token(), label: label || titles[kind], changes: [patch(data, key, result.data)] });
    close();
  }
  function remove() {
    if (
      !request.key ||
      !confirm("Remove this record from the active plan? The server retains its change history.")
    )
      return;
    submit({ id: token(), label: titles[kind], changes: [patch(data, request.key, null)] });
    close();
  }
  const plan = get("profile");
  const income = get("income");
  const spending = get("spending");
  const receipt = get("receipt");
  const goal = get("goal");
  const reserve = get("reserve");
  const transfer = get("transfer");
  const reconciliation = get("reconciliation");
  return (
    <Sheet title={titles[kind]} close={close}>
      <form onSubmit={save} onChange={() => setError("")}>
        {kind === "profile" && (
          <>
            <p className="quiet">
              Use the closing spendable account balance. Leave out bill reserves, goal savings and
              emergency funds.
            </p>
            <div className="pair">
              <Money name="balance" label="Spendable balance" initial={plan.balance} optional />
              <DateField
                name="asOf"
                label="Balance date"
                initial={plan.asOf ?? date}
                past
                optional
              />
            </div>
            <div className="pair">
              <Money name="floor" label="Minimum cash to keep" initial={plan.floor} optional />
              <Money
                name="emergency"
                label="Emergency cash held separately"
                initial={plan.emergency ?? 0}
              />
            </div>
            <label className="check">
              <input type="checkbox" name="complete" defaultChecked={plan.complete} />I entered all
              ongoing costs, minimum debt payments, outstanding card debits and near-term needs.
            </label>
          </>
        )}
        {kind === "income" && (
          <>
            <Text name="label" label="Income name" initial={income.label} />
            <div className="pair">
              <Money name="amount" label="Net amount" initial={income.amount} />
              <DateField name="date" label="First payday" initial={income.date ?? date} />
            </div>
            <label>
              Frequency
              <select
                name="cadence"
                value={cadence}
                onChange={(e) => {
                  const frequency = e.target.value as typeof cadence;
                  setCadence(frequency);
                  if (frequency === "Once") setConfirmed(false);
                }}
              >
                <option>Monthly</option>
                <option>Once</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="confirmed"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Confirmed income
            </label>
            <DateField name="end" label="Last expected date" initial={income.end} optional />
            <p className="quiet">
              Use Once for holiday pay and other irregular income. Confirmed one-offs appear in cash
              flow separately from regular monthly capacity.
            </p>
          </>
        )}
        {kind === "receipt" && (
          <>
            <Text name="label" label="Income name" initial={receipt.label} />
            <div className="pair">
              <Money name="amount" label="Amount received" initial={receipt.amount} />
              <DateField name="date" label="Booked date" initial={receipt.date ?? localDate} past />
            </div>
            {receipt.expectedDate && (
              <p className="quiet">Matches the expected income on {receipt.expectedDate}.</p>
            )}
          </>
        )}
        {kind === "spending" && (
          <>
            <Text name="label" label="Description" initial={spending.label} />
            <div className="pair">
              <Money name="amount" label="Amount" initial={spending.amount} />
              <DateField name="date" label="Booked date" initial={spending.date ?? date} past />
            </div>
            <Text name="category" label="Category" initial={spending.category} max={60} />
            <label>
              Type
              <select name="type" defaultValue={spending.type ?? "purchase"}>
                <option value="purchase">Purchase</option>
                <option value="cardPurchase">Credit card purchase</option>
                <option value="cardRepayment">Card repayment</option>
                <option value="refund">Refund</option>
                <option value="reimbursement">Reimbursement</option>
              </select>
            </label>
            <p className="quiet">
              Card purchases count toward flexible spending. Record the repayment once for bank cash
              flow. If it is a scheduled bill, confirm that bill instead.
            </p>
          </>
        )}
        {kind === "allowance" && (
          <>
            <Text name="category" label="Category" initial={get("allowance").category} max={60} />
            <Money name="amount" label="Monthly limit" initial={get("allowance").amount} />
            <p className="quiet">
              Applies from {month} until you set a later limit. Set a limit of zero to stop
              budgeting for this category.
            </p>
          </>
        )}
        {kind === "reserve" && (
          <>
            <label>
              Bill
              <select name="schedule" required defaultValue={reserve.schedule ?? ""}>
                <option value="">Select a recurring bill</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.versions.at(-1)?.name}
                  </option>
                ))}
              </select>
            </label>
            <Money name="amount" label="Already reserved" initial={reserve.amount} />
            <DateField
              name="asOf"
              label="Reserve balance date"
              initial={reserve.asOf ?? date}
              past
            />
            <p className="quiet">
              Enter the balance at the end of this date. Record later deposits as transfers and use
              the reserve field when booking a bill.
            </p>
          </>
        )}
        {kind === "goal" && (
          <>
            <Text name="label" label="Goal name" initial={goal.label} />
            <div className="pair">
              <Money name="target" label="Target" initial={goal.target} />
              <Money name="allocated" label="Already allocated" initial={goal.allocated ?? 0} />
            </div>
            <div className="pair">
              <DateField name="asOf" label="Balance date" initial={goal.asOf ?? date} past />
              <DateField name="deadline" label="Deadline" initial={goal.deadline} />
            </div>
            <div className="pair">
              <label>
                Priority (1 is highest)
                <input
                  type="number"
                  name="priority"
                  required
                  min={1}
                  max={1000}
                  defaultValue={goal.priority ?? 1}
                />
              </label>
              <label>
                Purpose
                <select name="type" defaultValue={goal.type ?? "Short term"}>
                  <option>Emergency</option>
                  <option>Short term</option>
                  <option>Long term</option>
                </select>
              </label>
            </div>
          </>
        )}
        {kind === "transfer" && (
          <>
            <Text name="label" label="Transfer description" initial={transfer.label} />
            <label>
              Fund
              <select
                name="target"
                required
                value={transferTarget}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">Choose a fund</option>
                {goals.map(({ key, body }) => (
                  <option key={key} value={key}>
                    {body.label}
                  </option>
                ))}
                {reserves.map(({ key, body }) => (
                  <option key={key} value={key}>
                    Reserve ·{" "}
                    {items.find((i) => i.id === body.schedule)?.versions.at(-1)?.name ??
                      body.schedule}
                  </option>
                ))}
                <option value="emergency">Emergency cash</option>
                <option value="long-term">Long-term savings</option>
              </select>
            </label>
            <div className="pair">
              <Money name="amount" label="Transfer amount" initial={transfer.amount} />
              <DateField name="date" label="Booked date" initial={transfer.date ?? date} past />
            </div>
            <label>
              Direction
              <select name="direction" defaultValue={transfer.direction ?? "deposit"}>
                <option value="deposit">Put money aside</option>
                <option value="withdrawal">Return to spendable cash</option>
              </select>
            </label>
          </>
        )}
        {kind === "reconciliation" && (
          <>
            <p className="quiet">
              Enter spendable bank balances immediately before and at the end of {month}. Use the
              same accounts for both.
            </p>
            <div className="pair">
              <Money name="opening" label="Opening balance" initial={reconciliation.opening} />
              <Money name="closing" label="Closing balance" initial={reconciliation.closing} />
            </div>
            <label>
              Explain any difference
              <textarea name="note" maxLength={1000} defaultValue={reconciliation.note} />
            </label>
            <p className="quiet">
              Compare the calculated closing balance with the bank statement dated {endOf(month)}.
            </p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <Button type="submit">
          Save {kind === "spending" ? "spending" : kind === "profile" ? "balance" : kind}
        </Button>
        {!!last && ["income", "spending", "receipt", "transfer", "goal"].includes(kind) && (
          <button type="button" className="danger" onClick={remove}>
            Remove record
          </button>
        )}
      </form>
    </Sheet>
  );
}

function Money({
  name,
  label,
  initial,
  optional,
}: {
  name: string;
  label: string;
  initial?: number | null;
  optional?: boolean;
}) {
  return (
    <label>
      {label} (€)
      <input
        name={name}
        required={!optional}
        inputMode="decimal"
        placeholder="0,00"
        defaultValue={initial == null ? "" : (initial / 100).toFixed(2).replace(".", ",")}
      />
    </label>
  );
}
function Text({
  name,
  label,
  initial,
  max = 100,
}: {
  name: string;
  label: string;
  initial?: string;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input name={name} required maxLength={max} defaultValue={initial} />
    </label>
  );
}
function DateField({
  name,
  label,
  initial,
  past,
  optional,
}: {
  name: string;
  label: string;
  initial?: string;
  past?: boolean;
  optional?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        required={!optional}
        type="date"
        min="1900-01-01"
        max={past ? today() : "2199-12-31"}
        defaultValue={initial}
      />
    </label>
  );
}
