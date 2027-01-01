import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { BillImport } from "../components/BillImport";
import { BudgetForm, type FormRequest } from "../components/BudgetForm";
import { reserveStatus } from "../lib/budget";
import { at, cycles, endOf, euro, shift, today } from "../lib/expenses";
import {
  bills,
  categoryCatalog,
  categoryOf,
  monthlyEquivalent,
  nextBill,
  schedules,
} from "../lib/ledger";
import { useLedger } from "./Layout";

function statusTone(status: string) {
  if (status === "Active") return "pill ok";
  if (status === "Future") return "pill info";
  if (status === "Paused") return "pill amber";
  return "pill";
}

export function Schedules() {
  const { data, month, date, edit } = useLedger();
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState<FormRequest | null>(null);
  const [query, search] = useState("");
  const [category, selectCategory] = useState("");
  const [cycle, setCycle] = useState("");
  const [filter, setFilter] = useState(false);
  const [order, setOrder] = useState("Date");
  const [state, setState] = useState("");
  const now = today();
  const twelve = endOf(shift(date.slice(0, 7), 11));
  const reserves = reserveStatus(data, now);
  const scheduled = bills(data, date, twelve, now);
  const rows = schedules(data)
    .filter((s) => !s.hidden)
    .map((item) => {
      const next = nextBill(data, item, date);
      const v = next?.terms ?? at(item, date) ?? item.versions[0];
      const current = at(item, date);
      const status = current?.archived
        ? "Archived"
        : current?.paused
          ? "Paused"
          : !current
            ? "Future"
            : next
              ? "Active"
              : "Ended";
      return {
        item,
        next,
        v,
        status,
        future: item.versions.slice(1).find((other) => other.effective > date),
        annual: scheduled
          .filter((row) => row.schedule === item.id && row.status !== "Skipped")
          .reduce((sum, row) => sum + row.terms.amount, 0),
      };
    });
  const catalog = categoryCatalog(
    data,
    rows.map(({ v }) => v.category),
  );
  const active = catalog.has(category) ? category : "";
  const result = rows
    .filter(
      ({ v, status }) =>
        (!active || active === categoryOf(data, v.category).id) &&
        (!cycle || cycle === v.recurrence) &&
        (!state || state === status) &&
        `${v.name} ${v.notes} ${v.category}`.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "Name"
        ? a.v.name.localeCompare(b.v.name)
        : order === "Amount"
          ? b.v.amount - a.v.amount
          : (a.next?.due ?? "9999").localeCompare(b.next?.due ?? "9999"),
    );
  const reset = () => {
    search("");
    selectCategory("");
    setCycle("");
    setState("");
    setOrder("Date");
  };
  const monthly = (items: typeof rows) =>
    items
      .filter((row) => row.status === "Active")
      .reduce((sum, row) => sum + monthlyEquivalent(row.v), 0);
  const activeCount = rows.filter((row) => row.status === "Active").length;
  const scheduledMonth = bills(data, `${month}-01`, endOf(month), now)
    .filter((bill) => bill.status !== "Skipped")
    .reduce((sum, bill) => sum + bill.terms.amount, 0);
  const annualTotal = rows.reduce((sum, row) => sum + row.annual, 0);
  const reservedTotal = reserves.reduce((sum, r) => sum + r.balance, 0);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Bills</h1>
        <div className="actions">
          <button type="button" className="outline" onClick={() => setImporting(true)}>
            CSV
          </button>
          <button type="button" className="outline" onClick={() => edit()}>
            Add bill
          </button>
        </div>
      </div>

      <dl className="bento-kpis">
        <div className="kpi-tile hero">
          <div className="kpi-top">
            <dt>Full monthly equivalent</dt>
            <span className="pill amber">{activeCount} active</span>
          </div>
          <dd>{euro(monthly(rows))}</dd>
          <div className="kpi-foot">
            <span>Spread across the year · {euro(annualTotal)} dated next 12 mo.</span>
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>Scheduled in {month}</dt>
          </div>
          <dd>{euro(scheduledMonth)}</dd>
          <div className="kpi-foot">
            <span>Actual calendar</span>
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>Bill reserves</dt>
            <span className="pill">{reserves.length} funds</span>
          </div>
          <dd className="amber-text">{euro(reservedTotal)}</dd>
          <div className="kpi-foot">
            <span>Set aside for irregular bills</span>
          </div>
        </div>
      </dl>

      <div className="columns">
        <section className="panel">
          <div className="panel-head">
            <h2>Recurring commitments</h2>
            <span className="pill">
              {result.length} of {rows.length}
            </span>
          </div>

          <div className="search">
            <input
              type="search"
              aria-label="Search expenses"
              placeholder="Search bills"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label="Filters and sort"
              aria-expanded={filter}
              onClick={() => setFilter(!filter)}
            >
              <SlidersHorizontal size={18} />
            </button>
          </div>

          {(active || cycle || state) && (
            <div className="actions chips" style={{ marginBottom: 10 }}>
              {active && (
                <button type="button" onClick={() => selectCategory("")}>
                  {catalog.get(active)} ×
                </button>
              )}
              {cycle && (
                <button type="button" onClick={() => setCycle("")}>
                  {cycle} ×
                </button>
              )}
              {state && (
                <button type="button" onClick={() => setState("")}>
                  {state} ×
                </button>
              )}
            </div>
          )}

          {filter && (
            <div className="filters">
              <select
                aria-label="Category"
                value={active}
                onChange={(e) => selectCategory(e.target.value)}
              >
                <option value="">All categories</option>
                {[...catalog].map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Recurrence"
                value={cycle}
                onChange={(e) => setCycle(e.target.value)}
              >
                <option value="">All frequencies</option>
                {cycles.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select aria-label="State" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">All states</option>
                {["Active", "Future", "Paused", "Archived", "Ended"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select aria-label="Sort" value={order} onChange={(e) => setOrder(e.target.value)}>
                {["Date", "Name", "Amount"].map((c) => (
                  <option key={c} value={c}>
                    By {c.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
          )}

          {result.length !== rows.length && (
            <p className="quiet" style={{ marginBottom: 8 }}>
              Filtered monthly equivalent · {euro(monthly(result))}
            </p>
          )}

          <div className="row-list">
            {result.map(({ item, next, v, status, future }) => {
              const cat = categoryOf(data, v.category).label;
              const initial = (cat.trim()[0] || v.name.trim()[0] || "€").toUpperCase();
              const nextLabel = next
                ? v.recurrence === "Yearly"
                  ? `Next renewal ${next.due}`
                  : `Next ${next.due}`
                : "No upcoming";
              return (
                <div className="payment-line" key={item.id}>
                  <button
                    type="button"
                    className="entry bill-row"
                    onClick={() => edit({ id: item.id })}
                  >
                    <span
                      className={`entry-icon${status !== "Active" ? " muted" : ""}`}
                      aria-hidden="true"
                    >
                      {initial}
                    </span>
                    <span className="bill-row-main">
                      <span className="bill-row-top">
                        <span className="bill-row-name">{v.name}</span>
                        <span className="bill-row-price">
                          {euro(monthlyEquivalent(v))}
                          <span>/mo</span>
                        </span>
                      </span>
                      <span className="bill-row-sub">
                        <span className="bill-row-meta">
                          <span>
                            {cat} · {v.recurrence}
                          </span>
                          {status !== "Active" && (
                            <span className={statusTone(status)}>{status}</span>
                          )}
                          {v.automatic && <span className="pill">Auto</span>}
                        </span>
                        <span className="bill-row-date">{nextLabel}</span>
                      </span>
                      {future && (
                        <span className="bill-row-note">
                          Revision {future.effective} · {euro(future.amount)}
                          {future.archived ? " · ends" : future.paused ? " · paused" : ""}
                        </span>
                      )}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {!result.length && (
            <div className="empty">
              <p>
                {rows.length
                  ? "No matching bills"
                  : "No bills yet. Add the first recurring cost to get started."}
              </p>
              <button
                type="button"
                className="outline accent"
                onClick={rows.length ? reset : () => edit()}
              >
                {rows.length ? "Reset filters" : "Add a bill"}
              </button>
            </div>
          )}
        </section>

        <aside className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Bill reserves</h2>
              <button
                type="button"
                className="outline"
                disabled={!rows.length}
                onClick={() => setForm({ kind: "reserve" })}
              >
                Add reserve
              </button>
            </div>
            {reserves.length > 0 ? (
              <div>
                {reserves.map((reserve) => {
                  const target = reserve.next?.bill.terms.amount ?? 0;
                  const pct =
                    target > 0 ? Math.min(100, Math.round((reserve.balance / target) * 100)) : 100;
                  return (
                    <div className="meter-item" key={reserve.key}>
                      <div className="payment-line" style={{ borderTop: 0, padding: 0 }}>
                        <button
                          type="button"
                          className="entry"
                          style={{ padding: "4px 4px" }}
                          onClick={() => setForm({ kind: "reserve", key: reserve.key })}
                        >
                          <span className="entry-body">
                            <span className="entry-title">{reserve.label}</span>
                            <small>Usual allocation {euro(reserve.monthly)}/mo.</small>
                            {!!reserve.next?.perPayday && (
                              <small className="amber-text">
                                {euro(reserve.next.perPayday)} per payday · due{" "}
                                {reserve.next.bill.due}
                              </small>
                            )}
                            {!!reserve.next?.dueNow && (
                              <small className="danger">
                                {euro(reserve.next.dueNow)} unfunded · no payday before{" "}
                                {reserve.next.bill.due}
                              </small>
                            )}
                          </span>
                          <b>
                            {euro(reserve.balance)}
                            <small>{target > 0 ? `of ${euro(target)}` : "reserved"}</small>
                          </b>
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Transfer to ${reserve.label} reserve`}
                          onClick={() =>
                            setForm({
                              kind: "transfer",
                              initial: { kind: "transfer", target: reserve.key },
                            })
                          }
                        >
                          +
                        </button>
                      </div>
                      <div className="meter-track">
                        <div
                          className={`meter-fill${reserve.next?.dueNow ? " danger" : pct >= 100 ? " ok" : ""}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="quiet">
                Set money aside for irregular bills such as insurance and tax.
              </p>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Commitments breakdown</h2>
            </div>
            <dl className="metrics">
              <div>
                <dt>Full monthly equivalent</dt>
                <dd>{euro(monthly(rows))}</dd>
              </div>
              <div>
                <dt>Scheduled in {month}</dt>
                <dd>{euro(scheduledMonth)}</dd>
              </div>
              <div>
                <dt>Dated bills through {twelve}</dt>
                <dd>{euro(annualTotal)}</dd>
              </div>
            </dl>
            <p className="quiet" style={{ marginTop: 8 }}>
              Monthly equivalents spread recurring costs across the year. Dated bills use the actual
              calendar.
            </p>
          </section>
        </aside>
      </div>
      {importing && <BillImport close={() => setImporting(false)} />}
      {form && <BudgetForm request={form} close={() => setForm(null)} />}
    </div>
  );
}
