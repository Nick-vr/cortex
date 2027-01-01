import { useState } from "react";
import { BudgetForm, type FormRequest } from "../components/BudgetForm";
import { Forecast } from "../components/Forecast";
import { allocated, cashForecast, monthlyPlan } from "../lib/budget";
import { euro, today } from "../lib/expenses";
import { goalPlan } from "../lib/planning";
import { entries } from "../lib/records";
import { useLedger } from "./Layout";

export function Planning() {
  const { data } = useLedger();
  const [form, setForm] = useState<FormRequest | null>(null);
  const plan = entries(data, "profile")[0]?.body;
  const income = entries(data, "income");
  const now = today();
  const forecast = cashForecast(data, now);
  const currentPlan = monthlyPlan(data, now.slice(0, 7), now);
  const goals = goalPlan(data, now, currentPlan.capacity);
  const emergencyHeld = plan
    ? allocated(data, "emergency", plan.emergency, plan.asOf ?? now, now)
    : null;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Planning</h1>
        <button
          type="button"
          className="outline accent"
          onClick={() => setForm({ kind: "profile", key: "profile" })}
        >
          {plan ? "Edit balance" : "Set balance"}
        </button>
      </div>

      <dl className="bento-kpis">
        <div className="kpi-tile hero">
          <div className="kpi-top">
            <dt>Last reconciled balance{plan?.asOf ? ` · ${plan.asOf}` : ""}</dt>
            <span className="pill">
              {plan?.floor == null ? "No floor" : `Floor ${euro(plan.floor)}`}
            </span>
          </div>
          <dd>{plan?.balance == null ? "—" : euro(plan.balance)}</dd>
          <div className="kpi-foot">
            <span>
              Emergency cash held separately:{" "}
              <span className="ok-text">{emergencyHeld == null ? "—" : euro(emergencyHeld)}</span>
            </span>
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
            <dt>Cash floor</dt>
          </div>
          <dd>{plan?.floor == null ? "—" : euro(plan.floor)}</dd>
          <div className="kpi-foot">
            <span>Protected buffer</span>
          </div>
        </div>
      </dl>

      <div className="columns">
        <section className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Savings goals</h2>
              <button type="button" className="outline" onClick={() => setForm({ kind: "goal" })}>
                Add goal
              </button>
            </div>
            {goals.goals.length > 0 ? (
              <div>
                {goals.goals.map((goal) => (
                  <article className="meter-item" key={goal.key}>
                    <div className="payment-line" style={{ borderTop: 0, padding: 0 }}>
                      <button
                        type="button"
                        className="entry"
                        style={{ padding: "4px 4px" }}
                        onClick={() => setForm({ kind: "goal", key: goal.key })}
                      >
                        <span className="entry-icon" aria-hidden="true">
                          P{goal.body.priority}
                        </span>
                        <span className="entry-body">
                          <span className="entry-title">{goal.body.label}</span>
                          <span className="entry-meta">
                            <span className="pill">{goal.body.type}</span>
                            <span>Due {goal.body.deadline}</span>
                            {goal.remaining === 0 && <span className="pill ok">Funded</span>}
                            {goal.shortfall > 0 && <span className="pill danger">Shortfall</span>}
                          </span>
                        </span>
                        <b>
                          {euro(goal.saved)}
                          <small>of {euro(goal.body.target)}</small>
                        </b>
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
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
                          {goal.remaining === 0 ? "Funded" : (goal.finish ?? "No funded date")}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            ) : (
              <p className="quiet">
                Add a target, deadline and any money already allocated. Earlier priorities use
                monthly capacity first.
              </p>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Expected income</h2>
              <button type="button" className="outline" onClick={() => setForm({ kind: "income" })}>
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
                        <span>{body.date}</span>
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
          <Forecast forecast={forecast} />
        </aside>
      </div>
      {form && <BudgetForm request={form} close={() => setForm(null)} />}
    </div>
  );
}
