import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { BudgetForm, type FormRequest } from "../components/BudgetForm";
import { Forecast } from "../components/Forecast";
import { allocated, cashForecast, forecastRequirements, monthlyPlan } from "../lib/budget";
import { euro, fullDate, shortDate, today } from "../lib/expenses";
import { schedules } from "../lib/ledger";
import { goalPlan } from "../lib/planning";
import { entries, patch, token } from "../lib/records";
import { useLedger } from "./Layout";

export function Planning() {
  const { data, submit, readOnly } = useLedger();
  const [form, setForm] = useState<FormRequest | null>(null);
  const plan = entries(data, "profile")[0]?.body;
  const income = entries(data, "income");
  const now = today();
  const currentMonth = now.slice(0, 7);
  const forecast = cashForecast(data, now);
  const requirements = forecastRequirements(data, now);
  const currentPlan = monthlyPlan(data, currentMonth, now);
  const goals = goalPlan(data, now, currentPlan.capacity);
  const emergencyHeld = plan
    ? allocated(data, "emergency", plan.emergency, plan.asOf ?? now, now)
    : null;

  const transfers = entries(data, "transfer")
    .sort((a, b) => b.body.date.localeCompare(a.body.date))
    .slice(0, 12);
  const items = schedules(data);

  function fundLabel(target: string) {
    if (target === "emergency") return "Emergency cash";
    if (target === "long-term") return "Long-term savings";
    const g = entries(data, "goal").find((row) => row.key === target);
    if (g) return g.body.label;
    const r = entries(data, "reserve").find((row) => row.key === target);
    if (r) {
      return items.find((i) => i.id === r.body.schedule)?.versions.at(-1)?.name ?? r.body.schedule;
    }
    return target;
  }

  function reorderGoal(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= goals.goals.length) return;
    const reordered = [...goals.goals];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    submit({
      id: token(),
      label: `Reorder ${moved.body.label}`,
      changes: reordered.map((g, idx) => patch(data, g.key, { ...g.body, priority: idx + 1 })),
    });
  }

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Planning</h1>
        <button
          type="button"
          className="outline accent"
          disabled={readOnly}
          onClick={() => setForm({ kind: "profile", key: "profile" })}
        >
          {plan ? "Edit balance" : "Set balance"}
        </button>
      </div>

      <dl className="bento-kpis">
        <div className="kpi-tile hero">
          <div className="kpi-top">
            <dt>Last reconciled balance{plan?.asOf ? ` · ${fullDate(plan.asOf)}` : ""}</dt>
            <span className="pill">
              {plan?.floor == null ? "No floor" : `Floor ${euro(plan.floor)}`}
            </span>
          </div>
          <dd>{plan?.balance == null ? "—" : euro(plan.balance)}</dd>
          <div className="kpi-foot">
            <span>Spendable account starting point</span>
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>Monthly capacity</dt>
          </div>
          <dd className={currentPlan.capacity < 0 ? "danger" : "ok-text"}>
            {euro(currentPlan.capacity)}
          </dd>
          <div className="kpi-foot">
            <span>Available after bills</span>
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-top">
            <dt>Emergency cash</dt>
          </div>
          <dd className="ok-text">{emergencyHeld == null ? "—" : euro(emergencyHeld)}</dd>
          <div className="kpi-foot">
            <span>Held separately</span>
            <button
              type="button"
              className="next-tile-action"
              disabled={readOnly}
              onClick={() =>
                setForm({
                  kind: "transfer",
                  initial: { kind: "transfer", target: "emergency" },
                })
              }
            >
              Transfer
            </button>
          </div>
        </div>
      </dl>

      <div className="columns">
        <section className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Savings goals</h2>
              <button
                type="button"
                className="outline"
                disabled={readOnly}
                onClick={() => setForm({ kind: "goal" })}
              >
                Add goal
              </button>
            </div>
            {goals.goals.length > 0 ? (
              <div>
                {goals.goals.map((goal, index) => (
                  <article className="meter-item" key={goal.key}>
                    <div className="payment-line" style={{ borderTop: 0, padding: 0 }}>
                      <button
                        type="button"
                        className="entry"
                        style={{ padding: "4px 4px" }}
                        onClick={() => setForm({ kind: "goal", key: goal.key })}
                      >
                        <span className="entry-icon" aria-hidden="true">
                          #{index + 1}
                        </span>
                        <span className="entry-body">
                          <span className="entry-title">{goal.body.label}</span>
                          <span className="entry-meta">
                            <span>Due {fullDate(goal.body.deadline)}</span>
                            {goal.remaining === 0 && <span className="pill ok">Funded</span>}
                            {goal.shortfall > 0 && <span className="pill danger">Shortfall</span>}
                          </span>
                        </span>
                        <b>
                          {euro(goal.saved)}
                          <small>of {euro(goal.body.target)}</small>
                        </b>
                      </button>
                      {goals.goals.length > 1 && (
                        <div className="goal-reorder">
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Move ${goal.body.label} up`}
                            disabled={index === 0 || readOnly}
                            onClick={() => reorderGoal(index, -1)}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Move ${goal.body.label} down`}
                            disabled={index === goals.goals.length - 1 || readOnly}
                            onClick={() => reorderGoal(index, 1)}
                          >
                            <ArrowDown size={15} />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={readOnly}
                        aria-label={`Transfer to ${goal.body.label}`}
                        onClick={() =>
                          setForm({
                            kind: "transfer",
                            initial: { kind: "transfer", target: goal.key },
                          })
                        }
                      >
                        +
                      </button>
                    </div>
                    <progress
                      aria-label={`${goal.body.label} progress`}
                      max={Math.max(1, goal.body.target)}
                      value={Math.min(goal.body.target, goal.saved)}
                    />
                    <dl className="metrics">
                      <div>
                        <dt>Needed per month{goal.dates ? ` over ${goal.dates} paydays` : ""}</dt>
                        <dd>
                          {goal.monthly === null
                            ? `${euro(goal.remaining)} due`
                            : euro(goal.monthly)}
                        </dd>
                      </div>
                      <div>
                        <dt>Fits in current capacity</dt>
                        <dd>{euro(goal.affordable)}</dd>
                      </div>
                      {goal.shortfall > 0 && (
                        <div>
                          <dt>
                            {goal.overdue
                              ? "Past deadline"
                              : goal.monthly === null
                                ? "No paydays before deadline"
                                : "Monthly shortfall"}
                          </dt>
                          <dd className="danger">{euro(goal.shortfall)}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Projected finish</dt>
                        <dd>
                          {goal.remaining === 0
                            ? "Funded"
                            : goal.finish
                              ? fullDate(goal.finish)
                              : "No funded date"}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            ) : (
              <p className="quiet">
                Add a target and deadline. Higher goals receive monthly capacity first.
              </p>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Expected income</h2>
              <button
                type="button"
                className="outline"
                disabled={readOnly}
                onClick={() => setForm({ kind: "income" })}
              >
                Add income
              </button>
            </div>
            {income.length > 0 ? (
              <div className="row-list">
                {income.map(({ key, body }) => (
                  <button
                    key={key}
                    type="button"
                    className="entry"
                    onClick={() => setForm({ kind: "income", key })}
                  >
                    <span className="entry-icon paid" aria-hidden="true">
                      +
                    </span>
                    <span className="entry-body">
                      <span className="entry-title">{body.label}</span>
                      <span className="entry-meta">
                        <span>{body.cadence}</span>
                        <span>{fullDate(body.date)}</span>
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
              <p className="quiet">Add regular paydays and any irregular income you expect.</p>
            )}
          </section>
        </section>

        <aside className="stack">
          <Forecast forecast={forecast} requirements={requirements} />

          <section className="panel">
            <div className="panel-head">
              <h2>Recent transfers</h2>
              <button
                type="button"
                className="outline"
                disabled={readOnly}
                onClick={() => setForm({ kind: "transfer" })}
              >
                Transfer
              </button>
            </div>
            {transfers.length > 0 ? (
              <div className="row-list">
                {transfers.map(({ key, body }) => {
                  const deposit = body.direction === "deposit";
                  return (
                    <button
                      key={key}
                      type="button"
                      className="entry"
                      onClick={() => setForm({ kind: "transfer", key })}
                    >
                      <span className="entry-body">
                        <span className="entry-title">{body.label}</span>
                        <span className="entry-meta">
                          <time dateTime={body.date}>{shortDate(body.date)}</time>
                          <span>{fundLabel(body.target)}</span>
                        </span>
                      </span>
                      <b className={deposit ? "ok-text" : "amber-text"}>
                        {deposit ? "→ " : "← "}
                        {euro(body.amount)}
                      </b>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="quiet">
                Record deposits or withdrawals for goals, bill reserves, emergency cash or long-term
                savings.
              </p>
            )}
          </section>
        </aside>
      </div>
      {form && <BudgetForm request={form} close={() => setForm(null)} />}
    </div>
  );
}
