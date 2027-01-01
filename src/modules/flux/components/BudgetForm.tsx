import { type FormEvent, useState } from "react";
import { Button } from "@/shared/ui/button";
import { endOf, formatCentsInput, fullDate, parseCents, today } from "../lib/expenses";
import { earlier, schedules } from "../lib/ledger";
import { type Data, entries, type Payload, patch, payload, token } from "../lib/records";
import { useLedger } from "../pages/Layout";
import { CategoryPicker } from "./CategoryPicker";
import { Confirm, type ConfirmRequest } from "./Confirm";
import { Sheet } from "./Sheet";

export type FormKind =
  | "profile"
  | "income"
  | "receipt"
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
  const [direction, setDirection] = useState<"deposit" | "withdrawal">(
    get("transfer").direction ?? "deposit",
  );
  const [categoryValue, setCategoryValue] = useState(get("spending").category ?? "");
  const [allocatedText, setAllocatedText] = useState(formatCentsInput(get("goal").allocated ?? 0));
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const goals = entries(data, "goal");
  const reserves = entries(data, "reserve");
  const items = schedules(data);
  const localDate = today();
  const defaultPast = earlier(date, localDate);

  function targetName(targetKey: string) {
    if (targetKey === "emergency") return "Emergency cash";
    if (targetKey === "long-term") return "Long-term savings";
    const foundGoal = goals.find((g) => g.key === targetKey);
    if (foundGoal) return foundGoal.body.label;
    const foundReserve = reserves.find((r) => r.key === targetKey);
    if (foundReserve) {
      return (
        items.find((i) => i.id === foundReserve.body.schedule)?.versions.at(-1)?.name ??
        foundReserve.body.schedule
      );
    }
    return "Fund";
  }

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const money = (key: string) => parseCents(value(key));
    const signed = (key: string) => {
      const positive = parseCents(value(key).replace(/^-/, ""));
      return positive === undefined ? undefined : value(key).startsWith("-") ? -positive : positive;
    };
    const label = value("label");
    const amount = money("amount");
    const dateVal = value("date");
    let key = request.key ?? token();
    let candidate: unknown;
    switch (kind) {
      case "profile":
        key = "profile";
        candidate = {
          kind,
          balance: value("balance") ? signed("balance") : null,
          asOf: value("asOf") || defaultPast,
          floor: value("floor") ? money("floor") : null,
          emergency: money("emergency") ?? 0,
          complete: true,
        };
        break;
      case "income":
        candidate = {
          kind,
          label,
          amount,
          date: dateVal,
          cadence: value("cadence"),
          confirmed: form.has("confirmed"),
          end: cadence === "Once" ? undefined : value("end") || undefined,
        };
        break;
      case "receipt":
        if (get("receipt").expected && get("receipt").expectedDate)
          key = `received:${get("receipt").expected}:${get("receipt").expectedDate}`;
        candidate = {
          kind,
          label,
          amount,
          date: dateVal,
          expected: get("receipt").expected,
          expectedDate: get("receipt").expectedDate,
        };
        break;
      case "spending":
        candidate = {
          kind,
          label,
          amount,
          date: dateVal,
          category: categoryValue.trim(),
          type: value("type"),
        };
        break;
      case "reserve":
        key = `reserve:${value("schedule")}`;
        candidate = {
          kind,
          schedule: value("schedule"),
          amount,
          asOf: value("asOf") || defaultPast,
        };
        break;
      case "goal": {
        const nextPriority =
          get("goal").priority ??
          Math.min(1000, Math.max(0, ...goals.map((g) => g.body.priority)) + 1);
        const allocatedCents = parseCents(allocatedText);
        candidate = {
          kind,
          label,
          target: money("target"),
          allocated: allocatedCents,
          asOf: value("asOf") || get("goal").asOf || defaultPast,
          priority: nextPriority,
          deadline: value("deadline"),
          type: get("goal").type ?? "Short term",
        };
        break;
      }
      case "transfer": {
        const autoLabel = `${direction === "deposit" ? "Deposit" : "Withdrawal"} · ${targetName(transferTarget)}`;
        candidate = {
          kind,
          label: label || autoLabel,
          amount,
          date: dateVal,
          target: transferTarget,
          direction,
        };
        break;
      }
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
    submit({
      id: token(),
      label: label || titles[kind],
      changes: [patch(data, key, result.data)],
    });
    close();
  }

  function remove() {
    if (!request.key) return;
    const keyToRemove = request.key;
    setConfirming({
      title: "Remove this record?",
      message:
        "This removes the record from your active plan. The server keeps its change history.",
      confirmLabel: "Remove record",
      danger: true,
      onConfirm: () => {
        submit({ id: token(), label: titles[kind], changes: [patch(data, keyToRemove, null)] });
        close();
      },
    });
  }

  const plan = get("profile");
  const income = get("income");
  const spending = get("spending");
  const receipt = get("receipt");
  const goal = get("goal");
  const reserve = get("reserve");
  const transfer = get("transfer");
  const reconciliation = get("reconciliation");
  const showGoalBalanceDate = (parseCents(allocatedText) ?? 0) > 0;

  return (
    <>
      <Sheet title={titles[kind]} close={close}>
        <form onSubmit={save} onChange={() => setError("")}>
          {kind === "profile" && (
            <>
              <p className="quiet">
                Enter your closing spendable account balance and safety floor. Exclude bill
                reserves, goal savings and emergency funds.
              </p>
              <div className="pair">
                <Money name="balance" label="Spendable balance" initial={plan.balance} />
                <Money name="floor" label="Minimum cash floor" initial={plan.floor} />
              </div>
              <div className="pair">
                <DateField
                  name="asOf"
                  label="Balance date"
                  initial={plan.asOf ?? defaultPast}
                  past
                />
                <Money
                  name="emergency"
                  label="Emergency cash"
                  initial={plan.emergency ?? 0}
                  optional
                />
              </div>
              <p className="quiet">
                The 12-month forecast assumes your ongoing bills and monthly income are entered.
              </p>
            </>
          )}
          {kind === "income" && (
            <>
              <Text name="label" label="Income name" initial={income.label} />
              <div className="pair">
                <Money name="amount" label="Net amount" initial={income.amount} />
                <DateField
                  name="date"
                  label={cadence === "Once" ? "Payday" : "First payday"}
                  initial={income.date ?? date}
                />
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
              {cadence === "Monthly" && (
                <DateField name="end" label="Last expected date" initial={income.end} optional />
              )}
              <p className="quiet">
                Use Once for holiday pay and irregular income. Confirmed one-offs appear in cash
                flow separately from regular monthly capacity.
              </p>
            </>
          )}
          {kind === "receipt" && (
            <>
              <Text name="label" label="Income name" initial={receipt.label} />
              <div className="pair">
                <Money name="amount" label="Amount received" initial={receipt.amount} />
                <DateField
                  name="date"
                  label="Booked date"
                  initial={receipt.date ?? defaultPast}
                  past
                />
              </div>
              {receipt.expectedDate && (
                <p className="quiet">
                  Matches expected income on {fullDate(receipt.expectedDate)}.
                </p>
              )}
            </>
          )}
          {kind === "spending" && (
            <>
              <Text name="label" label="Description" initial={spending.label} />
              <div className="pair">
                <Money name="amount" label="Amount" initial={spending.amount} />
                <DateField
                  name="date"
                  label="Booked date"
                  initial={spending.date ?? defaultPast}
                  past
                />
              </div>
              <CategoryPicker
                ledger={data}
                value={categoryValue}
                onChange={(nextCat) => {
                  setCategoryValue(nextCat);
                  setError("");
                }}
              />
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
                Card purchases count toward spending. Record the repayment once for bank cash flow.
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
              <details>
                <summary>Snapshot date ({fullDate(reserve.asOf ?? defaultPast)})</summary>
                <div className="form-grid" style={{ marginTop: 8 }}>
                  <DateField
                    name="asOf"
                    label="Reserve balance date"
                    initial={reserve.asOf ?? defaultPast}
                    past
                  />
                </div>
              </details>
              <p className="quiet">
                Record later deposits as transfers and enter any reserve withdrawal when marking the
                bill paid.
              </p>
            </>
          )}
          {kind === "goal" && (
            <>
              <Text name="label" label="Goal name" initial={goal.label} />
              <div className="pair">
                <Money name="target" label="Target" initial={goal.target} />
                <label>
                  Already allocated (€)
                  <input
                    name="allocated"
                    required
                    inputMode="decimal"
                    placeholder="0,00"
                    value={allocatedText}
                    onChange={(e) => setAllocatedText(e.target.value)}
                  />
                </label>
              </div>
              <div className={showGoalBalanceDate ? "pair" : undefined}>
                <DateField name="deadline" label="Deadline" initial={goal.deadline} />
                {showGoalBalanceDate && (
                  <DateField
                    name="asOf"
                    label="Balance date"
                    initial={goal.asOf ?? defaultPast}
                    past
                  />
                )}
              </div>
            </>
          )}
          {kind === "transfer" && (
            <>
              <fieldset className="seg-control" aria-label="Transfer direction">
                <button
                  type="button"
                  className={direction === "deposit" ? "active" : ""}
                  aria-pressed={direction === "deposit"}
                  onClick={() => setDirection("deposit")}
                >
                  Put money aside
                </button>
                <button
                  type="button"
                  className={direction === "withdrawal" ? "active" : ""}
                  aria-pressed={direction === "withdrawal"}
                  onClick={() => setDirection("withdrawal")}
                >
                  Return to cash
                </button>
              </fieldset>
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
                <DateField
                  name="date"
                  label="Booked date"
                  initial={transfer.date ?? defaultPast}
                  past
                />
              </div>
              <Text
                name="label"
                label="Description (optional)"
                initial={transfer.label}
                optional
                placeholder={
                  transferTarget
                    ? `${direction === "deposit" ? "Deposit" : "Withdrawal"} · ${targetName(transferTarget)}`
                    : "Optional note"
                }
              />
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
                Compare the calculated closing balance with the bank statement dated{" "}
                {fullDate(endOf(month))}.
              </p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <Button type="submit">
            Save {kind === "spending" ? "spending" : kind === "profile" ? "balance" : kind}
          </Button>
          {!!last &&
            ["income", "spending", "receipt", "transfer", "goal", "reserve"].includes(kind) && (
              <button type="button" className="outline danger" onClick={remove}>
                Remove record
              </button>
            )}
        </form>
      </Sheet>
      <Confirm request={confirming} close={() => setConfirming(null)} />
    </>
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
        defaultValue={formatCentsInput(initial)}
      />
    </label>
  );
}
function Text({
  name,
  label,
  initial,
  max = 100,
  optional,
  placeholder,
}: {
  name: string;
  label: string;
  initial?: string;
  max?: number;
  optional?: boolean;
  placeholder?: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        required={!optional}
        maxLength={max}
        placeholder={placeholder}
        defaultValue={initial}
      />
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
