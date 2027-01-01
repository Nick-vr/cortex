import { Link } from "@tanstack/react-router";
import { AlertTriangle, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { BillRow } from "../components/BillRow";
import { BudgetForm, type FormRequest } from "../components/BudgetForm";
import { Forecast, ForecastSparkline } from "../components/Forecast";
import { cashForecast, monthlyPlan, total } from "../lib/budget";
import { endOf, euro, monthName, today } from "../lib/expenses";
import { categoryCatalog, categoryOf, earlier as earliest, later, schedules } from "../lib/ledger";
import { goalPlan } from "../lib/planning";
import { useLedger } from "./Layout";

export function Payments() {
  const { data, month, pay } = useLedger();
  const [form, setForm] = useState<FormRequest | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [quickFilter, setQuickFilter] = useState<"all" | "open">("all");
  const [filters, setFilters] = useState(false);
  const now = today();
  const monthPlan = monthlyPlan(data, month, now);
  const goals = goalPlan(data, now, monthPlan.capacity);
  const forecast = cashForecast(data, now);
  const rows = monthPlan.rows;
  const openRows = rows.filter((r) => r.remaining > 0 && r.status !== "Skipped");
  const earlier = monthPlan.open.filter((row) => row.due < `${month}-01` && row.due < now);
  const next = monthPlan.open.find((row) => row.due >= now);
  const nextVersion =
    next &&
    schedules(data)
      .find((s) => s.id === next.schedule)
      ?.versions.find((r) => r.effective > (next.cut ?? next.due));
  const catalog = categoryCatalog(
    data,
    rows.map((row) => row.terms.category),
  );
  const active = catalog.has(category) ? category : "";
  const visible = rows.filter(
    (row) =>
      (quickFilter === "all" || (row.remaining > 0 && row.status !== "Skipped")) &&
      (!active || categoryOf(data, row.terms.category).id === active) &&
      (!status || row.status === status) &&
      `${row.terms.name} ${row.terms.category} ${row.terms.notes}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const expected = monthPlan.expected.filter((r) => !r.received);

  const flexPlan = monthPlan.flexible.categories.reduce((sum, c) => sum + c.plan, 0);
  const flexPct =
    flexPlan > 0
      ? Math.max(0, Math.min(100, Math.round((monthPlan.flexible.left / flexPlan) * 100)))
      : 0;
  const ringCircumference = 2 * Math.PI * 17;
  const ringDash = (flexPct / 100) * ringCircumference;
  const plannedTotal = total(monthPlan.planned, (r) => r.terms.amount);
  const outstandingTotal = total(rows, (r) => r.remaining);

  return (
    <div className="stack overview">
      <div className="page-head">
        <h1>Overview</h1>
        <button
          type="button"
          className="outline accent"
          onClick={() => setForm({ kind: "spending" })}
        >
          Record spending
        </button>
      </div>

      {forecast?.breach && (
        <div className="notice danger-box line" role="alert">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={17} aria-hidden="true" />
            Projected cash shortage · {forecast.breach} · Low {euro(forecast.low.balance)}
          </span>
        </div>
      )}

      {/* Modular Bento KPI Row */}
      <dl className="bento-kpis mobile-metrics">
        <div className={`kpi-tile hero${forecast?.breach ? " breach" : ""}`}>
          <div className="kpi-top">
            <dt>Cash above floor</dt>
            {forecast ? (
              <span className={`pill pill-dot ${forecast.breach ? "danger" : "ok"}`}>
                {forecast.breach ? "Below floor" : "12m Safe"}
              </span>
            ) : (
              <span className="pill amber">Setup needed</span>
            )}
          </div>
          <div className="hero-body">
            <div>
              <dd className={forecast?.breach ? "danger" : ""}>
                {forecast ? euro(forecast.available) : "Incomplete"}
              </dd>
              <div className="kpi-foot" style={{ marginTop: 6 }}>
                {forecast?.next ? (
                  <span>
                    Next payday {forecast.next.date.slice(5)} ·{" "}
                    <span className="amber-text">{euro(forecast.next.body.amount)}</span>
                  </span>
                ) : forecast ? (
                  <span>Lowest before payday: {euro(forecast.nextLow.balance)}</span>
                ) : (
                  <Link className="text-link" to="/flux/planning" search={{ month }}>
                    Complete the cash plan
                  </Link>
                )}
              </div>
            </div>
            {forecast && <ForecastSparkline forecast={forecast} />}
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>Flexible money left</dt>
            {monthPlan.flexible.overrun > 0 && <span className="pill danger">Over</span>}
          </div>
          <div className="gauge-row">
            <div>
              <dd className={monthPlan.flexible.left < 0 ? "danger" : ""}>
                {euro(monthPlan.flexible.left)}
              </dd>
              <div className="kpi-foot" style={{ marginTop: 4 }}>
                <span className="amber-text">{euro(monthPlan.daily)}</span> / day
              </div>
            </div>
            {flexPlan > 0 && (
              <svg className="radial-gauge" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="17" fill="none" stroke="#242834" strokeWidth="4.5" />
                <circle
                  cx="22"
                  cy="22"
                  r="17"
                  fill="none"
                  stroke={monthPlan.flexible.overrun > 0 ? "#fb7185" : "#fbbf24"}
                  strokeWidth="4.5"
                  strokeDasharray={`${ringDash} ${ringCircumference}`}
                  strokeLinecap="round"
                  transform="rotate(-90 22 22)"
                />
                <text
                  x="22"
                  y="25.5"
                  textAnchor="middle"
                  fill="#f4f5f7"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  {flexPct}%
                </text>
              </svg>
            )}
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>{next ? "Next bill" : "Month bills"}</dt>
            {next ? (
              <span className="pill amber">{next.due.slice(5)}</span>
            ) : (
              <span className="pill ok">Caught up</span>
            )}
          </div>
          {next ? (
            <>
              <dd>{euro(next.terms.amount)}</dd>
              <div className="kpi-foot">
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {next.terms.name}
                </span>
                <button type="button" className="next-tile-action" onClick={() => pay(next)}>
                  Settle
                </button>
              </div>
              {nextVersion && (
                <small className="quiet" style={{ marginTop: 0 }}>
                  Revision {nextVersion.effective} ·{" "}
                  {nextVersion.archived
                    ? "archived"
                    : nextVersion.paused
                      ? "paused"
                      : euro(nextVersion.amount)}
                </small>
              )}
            </>
          ) : (
            <>
              <dd>{euro(outstandingTotal)}</dd>
              <div className="kpi-foot">
                <span>of {euro(plannedTotal)} scheduled</span>
              </div>
            </>
          )}
        </div>
      </dl>

      {earlier.length > 0 && (
        <section className="panel" style={{ borderColor: "rgba(251, 113, 133, 0.38)" }}>
          <details>
            <summary className="danger">
              <span>
                {earlier.length} earlier overdue · {euro(total(earlier, (r) => r.remaining))}
              </span>
            </summary>
            <div className="row-list" style={{ marginTop: 6 }}>
              {earlier.map((bill) => (
                <BillRow key={bill.id} bill={bill} />
              ))}
            </div>
          </details>
        </section>
      )}

      <div className="columns">
        <section className="stack">
          <div className="panel">
            <div className="panel-head">
              <h2>Payments due in {monthName(month)}</h2>
              {!!rows.length && (
                <div className="seg-pills">
                  <button
                    type="button"
                    aria-pressed={quickFilter === "all"}
                    className={quickFilter === "all" ? "active" : ""}
                    onClick={() => setQuickFilter("all")}
                  >
                    All ({rows.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={quickFilter === "open"}
                    className={quickFilter === "open" ? "active" : ""}
                    onClick={() => setQuickFilter("open")}
                  >
                    Open ({openRows.length})
                  </button>
                </div>
              )}
            </div>

            {!!rows.length && (
              <div className="search">
                <input
                  aria-label="Search payments"
                  type="search"
                  placeholder="Search payments"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Payment filters"
                  aria-expanded={filters}
                  onClick={() => setFilters(!filters)}
                >
                  <SlidersHorizontal size={18} />
                </button>
              </div>
            )}

            {(active || status) && (
              <div className="actions chips" style={{ marginBottom: 10 }}>
                {active && (
                  <button type="button" onClick={() => setCategory("")}>
                    {catalog.get(active)} ×
                  </button>
                )}
                {status && (
                  <button type="button" onClick={() => setStatus("")}>
                    {status} ×
                  </button>
                )}
              </div>
            )}

            {filters && (
              <div className="filters">
                <select
                  aria-label="Payment category"
                  value={active}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">All categories</option>
                  {[...catalog].map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Payment status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">All states</option>
                  {[
                    "Overdue",
                    "Due today",
                    "Upcoming",
                    "Part paid",
                    "Paid",
                    "Settled",
                    "Skipped",
                  ].map((state) => (
                    <option key={state}>{state}</option>
                  ))}
                </select>
              </div>
            )}

            {visible.length !== rows.length && (
              <p className="quiet" style={{ marginBottom: 8 }}>
                Filtered subtotal · {euro(total(visible, (r) => r.terms.amount))}
              </p>
            )}

            <div className="row-list">
              {visible.map((bill) => (
                <BillRow key={bill.id} bill={bill} />
              ))}
            </div>

            {!visible.length && (
              <div className="empty">
                <p>{rows.length ? "No matching payments" : "No payments due in this month."}</p>
                {!!rows.length && (
                  <button
                    type="button"
                    className="outline"
                    onClick={() => {
                      setQuery("");
                      setCategory("");
                      setStatus("");
                      setQuickFilter("all");
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            )}
          </div>

          {forecast && (
            <details className="panel">
              <summary>Projected movements through {forecast.next?.date ?? endOf(month)}</summary>
              <dl className="metrics" style={{ marginTop: 6 }}>
                {forecast.points
                  .filter(
                    (r) =>
                      r.date <= (forecast.next?.date ?? later(now, endOf(month))) &&
                      r.kind !== "spending",
                  )
                  .map((row) => (
                    <div key={row.id ?? `${row.date}:${row.label}:${row.balance}`}>
                      <dt>
                        {row.date} · {row.label}
                        {row.gross !== undefined ? ` · gross ${euro(-row.gross)}` : ""}
                      </dt>
                      <dd>{euro(row.amount)}</dd>
                    </div>
                  ))}
              </dl>
            </details>
          )}
        </section>

        <aside className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Month at a glance</h2>
              <span className="pill">{month}</span>
            </div>
            <dl className="mini-grid">
              <div className="mini-stat">
                <dt>Full scheduled bill total</dt>
                <dd>{euro(plannedTotal)}</dd>
              </div>
              <div className="mini-stat">
                <dt>Outstanding bills</dt>
                <dd className={outstandingTotal > 0 ? "amber" : "ok"}>{euro(outstandingTotal)}</dd>
              </div>
              <div className="mini-stat">
                <dt>Confirmed income</dt>
                <dd>{euro(monthPlan.expectedReliable)}</dd>
              </div>
              <div className="mini-stat">
                <dt>Monthly capacity</dt>
                <dd className={monthPlan.capacity < 0 ? "danger" : "ok"}>
                  {euro(monthPlan.capacity)}
                </dd>
              </div>
            </dl>

            <details>
              <summary>Full monthly breakdown</summary>
              <dl className="metrics">
                {monthPlan.expectedIrregular > 0 && (
                  <div>
                    <dt>Irregular or unconfirmed income</dt>
                    <dd>{euro(monthPlan.expectedIrregular)}</dd>
                  </div>
                )}
                <div>
                  <dt>Income received</dt>
                  <dd>{euro(monthPlan.received)}</dd>
                </div>
                <div>
                  <dt>Booked against this month’s bills</dt>
                  <dd>{euro(total(rows, (r) => r.booked))}</dd>
                </div>
                {rows.some((r) => r.legacy) && (
                  <div>
                    <dt>Legacy paid estimates</dt>
                    <dd>
                      {euro(
                        total(
                          rows.filter((r) => r.legacy),
                          (r) => r.terms.amount,
                        ),
                      )}
                    </dd>
                  </div>
                )}
                {monthPlan.flexible.overrun > 0 && (
                  <div>
                    <dt>Flexible overruns</dt>
                    <dd className="danger">{euro(monthPlan.flexible.overrun)}</dd>
                  </div>
                )}
                <div>
                  <dt>Daily / weekly flexible allowance</dt>
                  <dd>
                    {euro(monthPlan.daily)} / {euro(monthPlan.weekly)}
                  </dd>
                </div>
                {goals.goals.length > 0 && (
                  <>
                    <div>
                      <dt>Needed for savings goals per month</dt>
                      <dd>{euro(goals.monthlyRequired)}</dd>
                    </div>
                    <div>
                      <dt>Fits in monthly capacity</dt>
                      <dd>{euro(goals.monthlyAffordable)}</dd>
                    </div>
                    {goals.unresolved && (
                      <div>
                        <dt>Goal shortfall per month</dt>
                        <dd className="danger">
                          {euro(Math.max(0, goals.monthlyRequired - goals.monthlyAffordable))}
                        </dd>
                      </div>
                    )}
                    {goals.dueNow > 0 && (
                      <div>
                        <dt>Goals with no paydays before deadline</dt>
                        <dd className="danger">{euro(goals.dueNow)}</dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
              <p className="quiet" style={{ marginTop: 8 }}>
                {euro(monthPlan.income)} regular confirmed income less {euro(monthPlan.ordinary)}{" "}
                ordinary bills, {euro(monthPlan.flex)} flexible spending and overruns,{" "}
                {euro(monthPlan.oneOffs)} one-offs and {euro(monthPlan.funding)} bill funding.
              </p>
            </details>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Income</h2>
              <button
                className="outline"
                type="button"
                onClick={() => setForm({ kind: "receipt" })}
              >
                Record income
              </button>
            </div>
            {expected.length > 0 ? (
              <div className="row-list">
                {expected.map(({ key, body, date }) => (
                  <button
                    className="entry"
                    type="button"
                    key={`${key}:${date}`}
                    onClick={() =>
                      setForm({
                        kind: "receipt",
                        initial: {
                          kind: "receipt",
                          label: body.label,
                          amount: body.amount,
                          date: earliest(date, now),
                          expected: key,
                          expectedDate: date,
                        },
                      })
                    }
                  >
                    <span className="entry-icon paid" aria-hidden="true">
                      +
                    </span>
                    <span className="entry-body">
                      <span className="entry-title">{body.label}</span>
                      <span className="entry-meta">
                        <time dateTime={date}>{date}</time>
                        <span className={`pill ${body.confirmed ? "ok" : "amber"}`}>
                          {body.confirmed ? "Confirmed" : "Unconfirmed"}
                        </span>
                      </span>
                    </span>
                    <b className="ok-text">{euro(body.amount)}</b>
                  </button>
                ))}
              </div>
            ) : (
              <p className="quiet">All expected income for this month has been recorded.</p>
            )}
          </section>

          <Forecast forecast={forecast} />
        </aside>
      </div>
      {form && <BudgetForm request={form} close={() => setForm(null)} />}
    </div>
  );
}
