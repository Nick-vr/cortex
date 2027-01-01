import { lazy, Suspense, useState } from "react";
import { RenderBoundary, webgl } from "@/shared/components/RenderBoundary";
import { BudgetForm, type FormRequest } from "../components/BudgetForm";
import { CategoryEditor } from "../components/CategoryEditor";
import { Confirm, type ConfirmRequest } from "../components/Confirm";
import { total } from "../lib/budget";
import { euro, fullDate, monthName, shift, spendingTypeLabel, today } from "../lib/expenses";
import {
  actionBills,
  categoryOf,
  legacyConfirmations,
  monthlyEquivalent,
  schedules,
} from "../lib/ledger";
import { entries, patch, token } from "../lib/records";
import { csvExport, jsonExport, monthlyReview, verifyRestore } from "../lib/review";
import { useLedger } from "./Layout";

const Donut = lazy(() => import("../components/Donut"));
const palette = ["#fbbf24", "#f97316", "#34d399", "#60a5fa", "#a78bfa", "#f472b6", "#fb7185"];
const percent = new Intl.NumberFormat("nl-BE", { style: "percent", maximumFractionDigits: 1 });

function download(name: string, type: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Insights() {
  const { month } = useLedger();
  return <Report key={month} />;
}
function Report() {
  const { month, data, select, submit, pay, edit, queued, readOnly } = useLedger();
  const [selected, choose] = useState("");
  const [gl, setGl] = useState(webgl);
  const [form, setForm] = useState<FormRequest | null>(null);
  const [manage, setManage] = useState(false);
  const [restore, setRestore] = useState<ReturnType<typeof verifyRestore> | null>(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const now = today();
  const report = monthlyReview(data, month, now);
  const match = report.categories.find((row) => row.id === selected);
  const catalog = new Map(report.categories.map((row) => [row.id, row.name]));
  for (const { versions } of schedules(data))
    for (const v of versions) {
      const category = categoryOf(data, v.category);
      if (!catalog.has(category.id)) catalog.set(category.id, category.label);
    }
  for (const kind of ["spending", "allowance"] as const) {
    for (const { body } of entries(data, kind)) {
      const category = categoryOf(data, body.category);
      if (!catalog.has(category.id)) catalog.set(category.id, category.label);
    }
  }
  const parts = report.categories.map((r, i) => ({
    name: r.id,
    amount: r.planned,
    color: palette[i % palette.length],
  }));
  const donutTotal = total(parts, (p) => p.amount);
  const maxCategory = Math.max(1, ...report.categories.map((r) => Math.max(r.planned, r.booked)));
  const history = Array.from({ length: 6 }, (_, i) => {
    const m = shift(month, i - 5);
    const review = monthlyReview(data, m, now);
    return { m, planned: review.planned, actual: review.booked + review.flexibleActual };
  });
  const max = Math.max(1, ...history.flatMap((e) => [e.planned, Math.abs(e.actual)]));
  const unmatched = legacyConfirmations(data).unmatched;
  const upcoming = actionBills(data, now, `${shift(now.slice(0, 7), 2)}-01`).slice(0, 4);
  const equivalents = total(
    schedules(data)
      .filter((row) => !row.hidden)
      .flatMap((row) => {
        const terms = row.versions.findLast((v) => v.effective <= now);
        return terms && !terms.archived && !terms.paused && (!terms.end || terms.end >= now)
          ? [terms]
          : [];
      }),
    monthlyEquivalent,
  );
  const pending = entries(data, "settlement").length;

  return (
    <article className="stack report">
      <div className="page-head">
        <h1>Insights</h1>
        <span className="pill">{monthName(month)} review</span>
      </div>

      <dl className="bento-kpis">
        <div className="kpi-tile hero">
          <div className="kpi-top">
            <dt>Actual savings rate</dt>
            <span className={`pill ${report.netSavings >= 0 ? "ok" : "danger"}`}>
              {euro(report.netSavings)} net saved
            </span>
          </div>
          <dd className={report.rate !== null && report.rate > 0 ? "ok-text" : ""}>
            {report.rate === null ? "—" : percent.format(report.rate)}
          </dd>
          <div className="kpi-foot">
            <span>Income received: {euro(report.income)}</span>
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>Bills booked</dt>
          </div>
          <dd>{euro(report.booked)}</dd>
          <div className="kpi-foot">
            <span>of {euro(report.planned)} scheduled</span>
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>Bank check</dt>
            {report.reconciliation && (
              <span className={`pill ${report.difference ? "danger" : "ok"}`}>
                {report.difference ? "Check" : "Balanced"}
              </span>
            )}
          </div>
          <dd className={report.difference ? "danger" : ""}>
            {report.reconciliation ? euro(report.difference ?? 0) : "—"}
          </dd>
          <div className="kpi-foot">
            <span>{report.reconciliation ? "Unexplained diff." : "Not reconciled"}</span>
          </div>
        </div>
      </dl>

      <div className="columns">
        <section className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>By category</h2>
              <button
                type="button"
                className="outline"
                disabled={!catalog.size || readOnly}
                onClick={() => setManage(true)}
              >
                Categories
              </button>
            </div>
            {parts.some((part) => part.amount > 0) && gl && (
              <div className="donut-wrap">
                <div className="donut" aria-hidden="true">
                  <RenderBoundary onFail={() => setGl(false)}>
                    <Suspense fallback={null}>
                      <Donut
                        parts={parts.filter((part) => part.amount > 0)}
                        selected={selected}
                        choose={choose}
                        reduced={matchMedia("(prefers-reduced-motion: reduce)").matches}
                        onLost={() => setGl(false)}
                      />
                    </Suspense>
                  </RenderBoundary>
                </div>
                <div className="donut-center" aria-hidden="true">
                  <small>{match ? match.name : "Planned"}</small>
                  <b>{euro(match ? match.planned : donutTotal)}</b>
                </div>
              </div>
            )}
            <div className="row-list">
              {report.categories.map((row, i) => {
                const color = palette[i % palette.length];
                const barWidth = Math.round(
                  (Math.max(row.booked, row.planned) / maxCategory) * 100,
                );
                return (
                  <button
                    key={row.id}
                    type="button"
                    className="entry"
                    aria-pressed={selected === row.id}
                    onClick={() => choose(selected === row.id ? "" : row.id)}
                  >
                    <i className="cat-dot" style={{ background: color }} aria-hidden="true" />
                    <span className="entry-body">
                      <span className="entry-title">{row.name}</span>
                      <span className="cat-bar-track" aria-hidden="true">
                        <i style={{ width: `${barWidth}%`, background: color }} />
                      </span>
                    </span>
                    <b>
                      {euro(row.booked)}
                      <small>of {euro(row.planned)} planned</small>
                    </b>
                  </button>
                );
              })}
            </div>
            {!report.categories.length && (
              <p className="quiet">No category activity for this month.</p>
            )}
            {match && (
              <div className="category-detail">
                <h3 style={{ marginBottom: 8 }}>{match.name} · contributing entries</h3>
                <div className="row-list">
                  {report.scheduled
                    .filter((b) => categoryOf(data, b.terms.category).id === match.id)
                    .map((b) => (
                      <button
                        type="button"
                        className="entry"
                        key={b.id}
                        onClick={() => edit({ id: b.schedule, row: b })}
                      >
                        <span className="entry-body">
                          <span className="entry-title">{b.terms.name}</span>
                          <small>
                            Due {fullDate(b.due)} · {b.terms.recurrence}
                            {b.legacy ? " · inferred paid" : ""}
                          </small>
                        </span>
                        <b>{euro(b.terms.amount)}</b>
                      </button>
                    ))}
                  {report.actual
                    .filter((r) => categoryOf(data, r.category).id === match.id)
                    .map((r) => (
                      <div className="entry" key={r.id}>
                        <span className="entry-body">
                          <span className="entry-title">{r.name}</span>
                          <small>
                            Booked {fullDate(r.date)} · {r.type} · due {fullDate(r.due)}
                          </small>
                        </span>
                        <b>{euro(r.net)}</b>
                      </div>
                    ))}
                  {report.spend
                    .filter(({ body }) => categoryOf(data, body.category).id === match.id)
                    .map(({ key, body }) => (
                      <button
                        type="button"
                        className="entry"
                        key={key}
                        onClick={() => setForm({ kind: "spending", key })}
                      >
                        <span className="entry-body">
                          <span className="entry-title">{body.label}</span>
                          <small>
                            {fullDate(body.date)} · {spendingTypeLabel(body.type)}
                          </small>
                        </span>
                        <b>{euro(body.amount)}</b>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Six-month comparison</h2>
              <span className="pill">Planned vs booked</span>
            </div>
            <p className="quiet">
              Scheduled bills and booked spending on a shared baseline. Select a month to inspect.
            </p>
            <div className="trend-legend" aria-hidden="true">
              <span>
                <i className="planned" /> Planned
              </span>
              <span>
                <i className="actual" /> Booked
              </span>
              <span>
                <i className="over" /> Over plan
              </span>
              <span>
                <i className="negative" /> Net refund
              </span>
            </div>
            <div className="trend-grid">
              {history.map(({ m, planned, actual }) => {
                const over = actual > planned && planned > 0;
                return (
                  <button
                    className={`trend-col${m === month ? " current" : ""}`}
                    key={m}
                    type="button"
                    aria-label={`${monthName(m)}: ${euro(planned)} planned, ${euro(actual)} booked`}
                    onClick={() => select(m)}
                  >
                    <span className="trend-bars" aria-hidden="true">
                      <i
                        className="planned"
                        style={{ height: `${Math.max(4, Math.round((planned / max) * 100))}%` }}
                      />
                      <i
                        className={actual < 0 ? "negative" : over ? "over" : "actual"}
                        style={{
                          height: `${Math.max(4, Math.round((Math.abs(actual) / max) * 100))}%`,
                        }}
                      />
                    </span>
                    <span className="m-lbl">{monthName(m, true)}</span>
                    <span className="m-val">{euro(actual)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>{monthName(month)} details</h2>
            </div>
            <dl className="metrics">
              <div>
                <dt>Recorded spending, net</dt>
                <dd>{euro(report.flexibleActual)}</dd>
              </div>
              <div>
                <dt>Income received</dt>
                <dd>{euro(report.income)}</dd>
              </div>
              <div>
                <dt>Net savings transfers</dt>
                <dd>{euro(report.netSavings)}</dd>
              </div>
              {report.legacy > 0 && (
                <div>
                  <dt>Legacy paid estimates</dt>
                  <dd>{euro(report.legacy)}</dd>
                </div>
              )}
            </dl>
            <details>
              <summary>What the measures include</summary>
              <p>
                Savings rate is net transfers into emergency, goal and long-term funds divided by
                income received. Bill reserves and card repayments are excluded from savings. Legacy
                paid markers have no verified booked amount or date.
              </p>
            </details>
          </section>
        </section>

        <aside className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Reconciliation</h2>
              <button
                type="button"
                className="outline"
                disabled={readOnly}
                onClick={() => setForm({ kind: "reconciliation", key: `reconcile:${month}` })}
              >
                Reconcile
              </button>
            </div>
            {report.reconciliation ? (
              <>
                <dl className="metrics">
                  <div>
                    <dt>Opening balance</dt>
                    <dd>{euro(report.reconciliation.opening)}</dd>
                  </div>
                  <div>
                    <dt>Recorded spendable cash movement</dt>
                    <dd>{euro(report.netCash)}</dd>
                  </div>
                  <div>
                    <dt>Calculated closing balance</dt>
                    <dd>{euro(report.closing ?? 0)}</dd>
                  </div>
                  <div>
                    <dt>Closing bank balance</dt>
                    <dd>{euro(report.reconciliation.closing)}</dd>
                  </div>
                  <div>
                    <dt>Unexplained difference</dt>
                    <dd className={report.difference ? "danger" : "ok-text"}>
                      {euro(report.difference ?? 0)}
                    </dd>
                  </div>
                </dl>
                {report.reconciliation.note && (
                  <p style={{ marginTop: 8 }}>{report.reconciliation.note}</p>
                )}
                {report.difference !== 0 && (
                  <p className="quiet" style={{ marginTop: 6 }}>
                    Check for missing bookings, differences in booking dates, transfers or a card
                    repayment entered twice.
                  </p>
                )}
              </>
            ) : (
              <p className="quiet">
                Compare the month’s recorded cash movement with your opening and closing spendable
                bank balances.
              </p>
            )}
            {unmatched.length > 0 && (
              <details style={{ marginTop: 8 }}>
                <summary>{unmatched.length} unmatched legacy paid dates</summary>
                {unmatched.map((row) => (
                  <div key={`${row.schedule}:${row.due}`} className="line">
                    <p>
                      {row.name} · {fullDate(row.due)}
                    </p>
                    <button
                      type="button"
                      className="outline"
                      onClick={() => {
                        setConfirming({
                          title: "Acknowledge unmatched date?",
                          message:
                            "Acknowledge this unmatched marker? The original date stays in the legacy record and exports.",
                          confirmLabel: "Acknowledge",
                          onConfirm: () => {
                            submit({
                              id: token(),
                              label: row.name,
                              changes: [
                                patch(data, `l:${row.schedule}:${row.due}`, {
                                  kind: "legacyMarker",
                                  schedule: row.schedule,
                                  due: row.due,
                                  paid: false,
                                }),
                              ],
                            });
                          },
                        });
                      }}
                    >
                      Acknowledge
                    </button>
                  </div>
                ))}
              </details>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Recurring costs</h2>
            </div>
            <dl className="mini-grid">
              <div className="mini-stat">
                <dt>Normalized monthly</dt>
                <dd>{euro(equivalents)}</dd>
              </div>
              <div className="mini-stat">
                <dt>Normalized annual</dt>
                <dd className="amber">{euro(equivalents * 12)}</dd>
              </div>
            </dl>
            {report.scheduled.some((r) => r.terms.recurrence === "Yearly") && (
              <dl className="metrics" style={{ marginBottom: 8 }}>
                <div>
                  <dt>Annual bills due this month</dt>
                  <dd>
                    {euro(
                      total(
                        report.scheduled.filter((r) => r.terms.recurrence === "Yearly"),
                        (r) => r.terms.amount,
                      ),
                    )}
                  </dd>
                </div>
              </dl>
            )}
            <div className="row-list">
              {upcoming.map((r) => (
                <button className="entry" type="button" key={r.id} onClick={() => pay(r)}>
                  <span className="entry-body">
                    <span className="entry-title">{r.terms.name}</span>
                    <small>
                      {fullDate(r.due)} · {r.status}
                    </small>
                  </span>
                  <b>{euro(r.remaining)}</b>
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Private export</h2>
              <span className="pill">
                {pending} {pending === 1 ? "settlement" : "settlements"}
              </span>
            </div>
            <p className="quiet" style={{ marginBottom: 12 }}>
              Files download to this device and contain private financial information.
            </p>
            <div className="actions">
              <button
                className="outline"
                type="button"
                onClick={() =>
                  download(`flux-${month}.csv`, "text/csv;charset=utf-8", csvExport(data))
                }
              >
                CSV
              </button>
              <button
                className="outline"
                type="button"
                onClick={() =>
                  download(`flux-${month}.json`, "application/json", jsonExport(data, queued))
                }
              >
                JSON
              </button>
            </div>
            <details style={{ marginTop: 8 }}>
              <summary>Check a JSON restore offline</summary>
              <label>
                FLUX JSON file
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    setRestore(null);
                    setError("");
                    if (!file) return;
                    try {
                      setRestore(verifyRestore(await file.text()));
                    } catch {
                      setError("This file is invalid or uses an unsupported FLUX export version.");
                    }
                  }}
                />
              </label>
              {restore && (
                <div className="notice" role="status" style={{ marginTop: 8 }}>
                  <p>
                    {restore.schedules} bills · {restore.settlements} settlements · {restore.goals}{" "}
                    goals
                  </p>
                  <p>
                    {restore.entries} ledger entries · {restore.legacy} legacy records
                  </p>
                  {restore.warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                  <p>Checked on this device. The ledger was not changed.</p>
                </div>
              )}
              {error && <p role="alert">{error}</p>}
            </details>
          </section>
        </aside>
      </div>
      {form && <BudgetForm request={form} close={() => setForm(null)} />}
      {manage && <CategoryEditor catalog={catalog} close={() => setManage(false)} />}
      <Confirm request={confirming} close={() => setConfirming(null)} />
    </article>
  );
}
