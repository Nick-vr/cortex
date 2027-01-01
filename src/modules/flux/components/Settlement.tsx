import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { euro, parseCents, today } from "../lib/expenses";
import type { Bill } from "../lib/ledger";
import { type Ledger, type Operation, patch, token } from "../lib/records";
import { Sheet } from "./Sheet";

export function Settlement({
  bill,
  ledger: currentLedger,
  close,
  submit,
}: {
  bill: Bill;
  ledger: Ledger;
  close: () => void;
  submit: (operation: Operation) => void;
}) {
  const [ledger] = useState(currentLedger);
  const prior = bill.settlement;
  const [kind, setKind] = useState<"payment" | "refund" | "reimbursement">("payment");
  const [amount, setAmount] = useState(
    ((bill.remaining || bill.terms.amount) / 100).toFixed(2).replace(".", ","),
  );
  const [date, setDate] = useState(today);
  const [reserve, setReserve] = useState("");
  const [closed, setClosed] = useState((!prior && !bill.legacy) || !!prior?.closed || bill.legacy);
  const [correcting, setCorrecting] = useState("");
  const [error, setError] = useState("");
  const old = prior?.movements.find(({ id }) => id === correcting);
  return (
    <Sheet title={`Payment · ${bill.terms.name}`} close={close}>
      <p className="quiet">
        Due {bill.due} · {euro(bill.terms.amount)} · Outstanding {euro(bill.remaining)}
      </p>
      {bill.autoPaid && (
        <p className="notice">
          Automatically marked paid on {bill.due}. Record a movement below if the real amount
          differed, or skip this bill.
        </p>
      )}
      {bill.legacy && (
        <p className="notice">
          Legacy paid marker. The amount due is inferred. Actual amount and booking date are
          unknown.
        </p>
      )}
      {prior?.movements.map((entry) => (
        <div className="payment-line" key={entry.id}>
          <div className="entry">
            <span>
              {entry.date} · {entry.type}
              <small>
                {entry.correctedFrom
                  ?.map((row) => `Previously ${euro(row.amount)} on ${row.date}`)
                  .join(" · ")}
              </small>
            </span>
            <b>{euro(entry.amount)}</b>
          </div>
          <button
            type="button"
            className="outline"
            onClick={() => {
              setCorrecting(entry.id);
              setAmount((entry.amount / 100).toFixed(2));
              setDate(entry.date);
              setKind(entry.type);
              setReserve((entry.reserve / 100).toFixed(2));
            }}
          >
            Correct
          </button>
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = parseCents(amount);
          const funding = reserve ? parseCents(reserve) : 0;
          if (!value || funding === undefined || funding > value) {
            setError("Enter a positive amount and reserve use up to the payment amount.");
            return;
          }
          if (
            old &&
            !confirm(`Change ${euro(old.amount)} on ${old.date} to ${euro(value)} on ${date}?`)
          )
            return;
          const movement = {
            id: correcting || token(),
            date,
            amount: value,
            type: kind,
            reserve: kind === "payment" ? funding : 0,
            correctedFrom: old
              ? [
                  ...(old.correctedFrom ?? []),
                  { amount: old.amount, date: old.date, reserve: old.reserve },
                ]
              : undefined,
          };
          submit({
            id: token(),
            label: bill.terms.name,
            changes: [
              patch(ledger, `p:${bill.id}`, {
                kind: "settlement",
                original: prior?.original ?? {
                  schedule: bill.schedule,
                  due: bill.due,
                  cut: bill.cut,
                  terms: bill.terms,
                },
                closed,
                movements: [
                  ...(prior?.movements ?? []).filter(({ id }) => id !== correcting),
                  movement,
                ],
              }),
            ],
          });
          close();
        }}
      >
        <label>
          Movement
          <select
            value={kind}
            disabled={!!correcting}
            onChange={(e) => setKind(e.target.value as typeof kind)}
          >
            <option value="payment">Payment</option>
            <option value="refund">Refund</option>
            <option value="reimbursement">Reimbursement</option>
          </select>
        </label>
        <div className="pair">
          <label>
            Actual amount (€)
            <input
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Booked date
            <input
              required
              type="date"
              max={today()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        {kind === "payment" && (
          <label>
            Paid from bill reserve (€)
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={reserve}
              onChange={(e) => setReserve(e.target.value)}
            />
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} />
          Settle this bill in full
        </label>
        <p className="quiet">
          Leave unchecked to keep any unpaid balance open. Checking it accepts the booked total as
          final.
        </p>
        {error && <p role="alert">{error}</p>}
        <Button type="submit">{correcting ? "Save correction" : "Record movement"}</Button>
        {correcting && (
          <button type="button" className="outline" onClick={() => setCorrecting("")}>
            Cancel correction
          </button>
        )}
        {!prior && !bill.legacy && (
          <button
            type="button"
            className="outline"
            onClick={() => {
              const skipped = bill.status !== "Skipped";
              if (
                !confirm(
                  skipped ? `Skip the bill due ${bill.due}?` : `Restore the bill due ${bill.due}?`,
                )
              )
                return;
              submit({
                id: token(),
                label: bill.terms.name,
                changes: [
                  patch(ledger, `a:${bill.id}`, {
                    kind: "adjustment",
                    original: {
                      schedule: bill.schedule,
                      due: bill.due,
                      cut: bill.cut,
                      terms: bill.terms,
                    },
                    due: bill.due,
                    terms: bill.terms,
                    skipped,
                  }),
                ],
              });
              close();
            }}
          >
            {bill.status === "Skipped" ? "Restore bill" : "Skip this bill"}
          </button>
        )}
      </form>
    </Sheet>
  );
}
