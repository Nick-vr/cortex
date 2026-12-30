import { Circle, CircleCheck, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import {
  at,
  cycles,
  type Expense,
  endOf,
  euro,
  summary,
  type Terms,
  togglePaid,
} from "../lib/expenses";
import { useLedger } from "./Layout";
export function Schedules() {
  return <List schedules />;
}
export function Payments() {
  return <List schedules={false} />;
}
function List({ schedules }: { schedules: boolean }) {
  const { data, month, edit, change } = useLedger();
  const { rows, total, once, recurring, paid } = summary(data, month);
  const [query, search] = useState("");
  const [show, toggle] = useState(false);
  const [category, filter] = useState("");
  const [cycle, setCycle] = useState("");
  const [order, sort] = useState("Date");
  const [state, setState] = useState("");
  const last = endOf(month);
  const entries: { item: Expense; v: Terms; due: string; status: string }[] = schedules
    ? data.map((item) => {
        const v = at(item, last) ?? item.versions[0];
        const status = v.archived
          ? "Archived"
          : v.start > last || v.effective > last
            ? "Scheduled"
            : (v.end && v.end < last) || (v.recurrence === "Once" && v.payment < `${month}-01`)
              ? "Ended"
              : "Active";
        return { item, v, due: v.payment, status };
      })
    : rows.map((v) => ({
        item: data.find((e) => e.id === v.id) as Expense,
        v,
        due: v.due,
        status: v.paid ? "Paid" : "Scheduled",
      }));
  const result = entries
    .filter(
      ({ v, status }) =>
        (!category || category === v.category) &&
        (!cycle || cycle === v.recurrence) &&
        (!state || status === state) &&
        [v.name, v.notes, v.category].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "Amount"
        ? b.v.amount - a.v.amount
        : order === "Name"
          ? a.v.name.localeCompare(b.v.name)
          : a.due.localeCompare(b.due),
    );
  return (
    <>
      {!schedules && (
        <section className="totals">
          <p>Scheduled this month</p>
          <h1>{euro(total)}</h1>
          <div className="pair">
            <div>
              Recurring<strong>{euro(recurring)}</strong>
            </div>
            <div>
              One-time<strong>{euro(once)}</strong>
            </div>
            <div>
              Paid<strong>{euro(paid)}</strong>
            </div>
            <div>
              Outstanding<strong>{euro(total - paid)}</strong>
            </div>
          </div>
        </section>
      )}
      {(data.length > 0 || query) && (
        <div className="line">
          <input
            type="search"
            aria-label="Search expenses"
            placeholder="Search expenses"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button
            type="button"
            aria-label="Filters and sort"
            aria-expanded={show}
            onClick={() => toggle(!show)}
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
      )}
      {show && (
        <div className="filters">
          <select aria-label="Category" value={category} onChange={(e) => filter(e.target.value)}>
            <option value="">All categories</option>
            {[...new Set(data.flatMap((e) => e.versions.map((v) => v.category)))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select aria-label="Recurrence" value={cycle} onChange={(e) => setCycle(e.target.value)}>
            <option value="">All types</option>
            {cycles.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select aria-label="State" value={state} onChange={(e) => setState(e.target.value)}>
            <option value="">All states</option>
            {(schedules ? ["Active", "Scheduled", "Archived", "Ended"] : ["Paid", "Scheduled"]).map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
          <select aria-label="Sort" value={order} onChange={(e) => sort(e.target.value)}>
            {["Date", "Name", "Amount"].map((o) => (
              <option key={o} value={o}>
                By {o.toLowerCase()}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              filter("");
              setCycle("");
              sort("Date");
              setState("");
              search("");
            }}
          >
            Reset
          </button>
        </div>
      )}
      {result.map(({ item, v, due, status }) => (
        <div className="payment-line" key={item.id + due}>
          <button
            type="button"
            className="entry"
            onClick={() =>
              edit(
                item,
                schedules ? (v.effective.localeCompare(last) > 0 ? v.effective : last) : due,
              )
            }
          >
            {!schedules && <time dateTime={due}>{due.slice(-2)}</time>}
            <span>
              {v.name}
              <small>
                {v.category} · {v.recurrence}
                {status && ` · ${status}`}
              </small>
            </span>
            <b>{euro(v.amount)}</b>
          </button>
          {!schedules && (
            <button
              type="button"
              aria-label={`Paid · ${v.name} · ${due}`}
              aria-pressed={status === "Paid"}
              onClick={() => change({ id: item.id, value: togglePaid(item, due) })}
            >
              {status === "Paid" ? <CircleCheck size={21} /> : <Circle size={21} />}
            </button>
          )}
        </div>
      ))}
      {!result.length && (
        <div className="empty">
          <p>{entries.length ? "No matches" : schedules ? "No schedules" : "No payments due"}</p>
          <button type="button" onClick={() => edit()}>
            Add expense
          </button>
        </div>
      )}
    </>
  );
}
