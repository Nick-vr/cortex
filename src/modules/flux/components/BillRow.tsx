import { AlertCircle, Check, CircleDollarSign } from "lucide-react";
import { euro } from "../lib/expenses";
import { type Bill, categoryOf } from "../lib/ledger";
import { useLedger } from "../pages/Layout";

function pillTone(status: Bill["status"]) {
  if (status === "Overdue") return "pill danger";
  if (status === "Paid" || status === "Settled") return "pill ok";
  if (status === "Due today" || status === "Part paid") return "pill amber";
  return "pill";
}

export function BillRow({ bill }: { bill: Bill }) {
  const { data, edit, pay } = useLedger();
  const category = categoryOf(data, bill.terms.category).label;
  const paid = bill.status === "Paid" || bill.status === "Settled";
  const overdue = bill.status === "Overdue";
  const initial = (category.trim()[0] || bill.terms.name.trim()[0] || "€").toUpperCase();
  const statusLabel = `${bill.status}${bill.legacy ? " · legacy" : bill.autoPaid ? " · Auto" : ""}`;

  return (
    <div className="payment-line">
      <button
        className="entry"
        type="button"
        onClick={() => edit({ id: bill.schedule, row: bill })}
      >
        <span
          className={`entry-icon${paid ? " paid" : overdue ? " overdue" : ""}`}
          aria-hidden="true"
        >
          {paid ? <Check size={16} /> : overdue ? <AlertCircle size={16} /> : initial}
        </span>
        <span className="entry-body">
          <span className="entry-title">{bill.terms.name}</span>
          <span className="entry-meta">
            <time dateTime={bill.due}>
              {bill.due.slice(8)}/{bill.due.slice(5, 7)}
            </time>
            <span>{category}</span>
            <span className={pillTone(bill.status)}>{statusLabel}</span>
            {bill.terms.automatic && !bill.autoPaid && !paid && <span className="pill">Auto</span>}
            {bill.terms.estimated && <span className="pill">Estimate</span>}
          </span>
        </span>
        <b className={paid ? "settled" : undefined}>
          {euro(bill.terms.amount)}
          {bill.remaining > 0 && bill.booked > 0 && <small>{euro(bill.remaining)} open</small>}
          {bill.settlement?.closed && bill.booked !== bill.terms.amount && (
            <small>{euro(bill.booked)} booked</small>
          )}
        </b>
      </button>
      <button
        type="button"
        className={`pay${paid ? " is-paid" : ""}`}
        aria-label={`Payment · ${bill.terms.name} · ${bill.due}`}
        onClick={() => pay(bill)}
      >
        {paid ? <Check size={18} /> : <CircleDollarSign size={18} />}
      </button>
    </div>
  );
}
