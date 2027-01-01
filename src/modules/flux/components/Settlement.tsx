import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { euro, formatCentsInput, fullDate, parseCents, today } from "../lib/expenses";
import type { Bill } from "../lib/ledger";
import { entries, type Ledger, type Operation, patch, token } from "../lib/records";
import { Confirm, type ConfirmRequest } from "./Confirm";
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
  const hasReserve = entries(ledger, "reserve").some((r) => r.body.schedule === bill.schedule);
  const [kind, setKind] = useState<"payment" | "refund" | "reimbursement">("payment");
  const [amount, setAmount] = useState(formatCentsInput(bill.remaining || bill.terms.amount));
  const [date, setDate] = useState(today);
  const [reserve, setReserve] = useState("");
  const [closed, setClosed] = useState((!prior && !bill.legacy) || !!prior?.closed || bill.legacy);
  const [correcting, setCorrecting] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const old = prior?.movements.find(({ id }) => id === correcting);

  function saveMovement(value: number, funding: number) {
    const movement = {
      id: correcting || token(),
      date,
      amount: value,
      type: kind,
      reserve: kind === "payment" && hasReserve ? funding : 0,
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
          movements: [...(prior?.movements ?? []).filter(({ id }) => id !== correcting), movement],
        }),
      ],
    });
    close();
  }

  function removeMovement(entryId: string, entryLabel: string) {
    if (!prior) return;
    setConfirming({
      title: "Delete recorded movement?",
      message: `Remove ${entryLabel} from this bill? The bill will reopen if no payments remain.`,
      confirmLabel: "Delete movement",
      danger: true,
      onConfirm: () => {
        const remainingMovements = prior.movements.filter(({ id }) => id !== entryId);
        submit({
          id: token(),
          label: bill.terms.name,
          changes: [
            patch(ledger, `p:${bill.id}`, {
              kind: "settlement",
              original: prior.original,
              closed: remainingMovements.length > 0 ? prior.closed : false,
              movements: remainingMovements,
            }),
          ],
        });
        close();
      },
    });
  }

  return (
    <>
      <Sheet title={`Payment · ${bill.terms.name}`} close={close}>
        <p className="quiet">
          Due {fullDate(bill.due)} · {euro(bill.terms.amount)} · Outstanding {euro(bill.remaining)}
        </p>
        {bill.autoPaid && (
          <p className="notice">
            Automatically marked paid on {fullDate(bill.due)}. Record a movement below if the real
            amount differed, or skip this bill.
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
                {fullDate(entry.date)} · {entry.type}
                <small>
                  {entry.correctedFrom
                    ?.map((row) => `Previously ${euro(row.amount)} on ${fullDate(row.date)}`)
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
                setAmount(formatCentsInput(entry.amount));
                setDate(entry.date);
                setKind(entry.type);
                setReserve(entry.reserve ? formatCentsInput(entry.reserve) : "");
              }}
            >
              Correct
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label={`Delete ${entry.type} of ${euro(entry.amount)}`}
              onClick={() =>
                removeMovement(entry.id, `${euro(entry.amount)} on ${fullDate(entry.date)}`)
              }
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = parseCents(amount);
            const funding = hasReserve && reserve ? parseCents(reserve) : 0;
            if (!value || funding === undefined || funding > value) {
              setError("Enter a positive amount and reserve use up to the payment amount.");
              return;
            }
            if (old) {
              setConfirming({
                title: "Save payment correction?",
                message: `Change ${euro(old.amount)} on ${fullDate(old.date)} to ${euro(value)} on ${fullDate(date)}?`,
                confirmLabel: "Save correction",
                onConfirm: () => saveMovement(value, funding),
              });
              return;
            }
            saveMovement(value, funding);
          }}
        >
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
          {hasReserve && kind === "payment" && (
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
          <details open={!!correcting || !!prior || kind !== "payment" || !closed}>
            <summary>Partial payment, refund or options</summary>
            <div className="form-grid" style={{ marginTop: 8 }}>
              <label>
                Movement type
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
              <label className="check">
                <input
                  type="checkbox"
                  checked={closed}
                  onChange={(e) => setClosed(e.target.checked)}
                />
                Settle this bill in full
              </label>
              <p className="quiet">
                Leave unchecked to keep any unpaid balance open. Checking it accepts the booked
                total as final.
              </p>
            </div>
          </details>
          {error && <p role="alert">{error}</p>}
          <Button type="submit">
            {correcting
              ? "Save correction"
              : kind === "payment"
                ? "Record payment"
                : "Record movement"}
          </Button>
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
                setConfirming({
                  title: skipped ? "Skip this bill?" : "Restore this bill?",
                  message: skipped
                    ? `Skip the payment due ${fullDate(bill.due)}?`
                    : `Restore the payment due ${fullDate(bill.due)}?`,
                  confirmLabel: skipped ? "Skip bill" : "Restore bill",
                  onConfirm: () => {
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
                  },
                });
              }}
            >
              {bill.status === "Skipped" ? "Restore bill" : "Skip this bill"}
            </button>
          )}
        </form>
      </Sheet>
      <Confirm request={confirming} close={() => setConfirming(null)} />
    </>
  );
}
