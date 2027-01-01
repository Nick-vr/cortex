import { useState } from "react";
import { cashForecast, monthlyPlan } from "../lib/budget";
import { euro, parseCents, shift, today } from "../lib/expenses";
import { schedules } from "../lib/ledger";
import {
  allocateResidual,
  contributionDates,
  goalPlan,
  longTerm,
  type Scenario,
  type ScenarioKind,
  scenarioLedger,
  sustainableMonthly,
} from "../lib/planning";
import { entries } from "../lib/records";
import { useLedger } from "../pages/Layout";

const presets = [
  ["baseline", "Current plan"],
  ["raise", "€200 monthly raise"],
  ["car", "Buy a car"],
  ["cancel", "Cancel three subscriptions"],
  ["purchase", "€2,000 purchase in September"],
  ["invest", "Invest €150 monthly"],
  ["loss", "Lose income"],
  ["delay", "Delay a payday"],
] as const;
type Choice = "cash" | "debt" | "invest";
const reset = (date: string, income: string): Scenario => ({
  kind: "baseline",
  date,
  amount: 0,
  monthly: 0,
  income,
  cancel: [],
  delayDays: 7,
});
const number = (raw: string, min: number, max: number) =>
  raw === "" ? NaN : Math.min(max, Math.max(min, Number(raw)));

export default function Scenarios() {
  const { data } = useLedger();
  const now = today();
  const incomes = entries(data, "income").filter(
    ({ body }) => body.confirmed && body.cadence === "Monthly",
  );
  const [scenario, setScenario] = useState<Scenario>(() => reset(now, incomes[0]?.key ?? ""));
  const [choice, setChoice] = useState<Choice>("cash");
  const [share, setShare] = useState(0);
  const [debt, setDebt] = useState("");
  const [reserve, setReserve] = useState("");
  const [risk, setRisk] = useState("");
  const [years, setYears] = useState("");
  const [rate, setRate] = useState("4");
  const [downside, setDownside] = useState("-5");
  const [fee, setFee] = useState("0.5");
  const [inflation, setInflation] = useState("2");
  const [immediateInput, setImmediate] = useState("");
  const baseline = monthlyPlan(data, now.slice(0, 7), now);
  const [cashPlanMonth, setMonth] = useState(now.slice(0, 7));
  const scenarioReady = scenario.kind !== "cancel" || scenario.cancel.length === 3;
  const copy = scenarioReady && scenario.date ? scenarioLedger(data, scenario) : data;
  const cashMonth = cashPlanMonth || now.slice(0, 7);
  const plan = monthlyPlan(copy, cashMonth, now);
  const comparison = cashMonth === now.slice(0, 7) ? baseline : monthlyPlan(data, cashMonth, now);
  const currentCapacity = monthlyPlan(copy, now.slice(0, 7), now).capacity;
  const goals = goalPlan(copy, now, currentCapacity);
  const forecast = cashForecast(copy, now, goals.flows);
  const dates = forecast ? contributionDates(copy, now, forecast.through) : [];
  const limit = forecast ? sustainableMonthly(forecast, dates) : 0;
  const checks = !!forecast && !!risk && Number(years) >= 1 && !!debt && !!reserve;
  const allowed =
    checks &&
    debt === "no" &&
    reserve === "yes" &&
    !goals.unresolved &&
    !!forecast &&
    !forecast.breach;
  const monthlyLimit = choice === "invest" ? (allowed ? limit : 0) : limit;
  const allocation = allocateResidual(
    goals.residual,
    monthlyLimit,
    share,
    choice,
    scenario.kind === "invest" && choice === "invest" ? 15000 : undefined,
  );
  const extra = allocation.investment + allocation.debt;
  const result = extra
    ? cashForecast(copy, now, [
        ...goals.flows,
        ...dates.map((date) => ({
          date,
          amount: -extra,
          label: choice === "debt" ? "Extra debt repayment" : "Investment contribution",
          kind: "transfer" as const,
        })),
      ])
    : forecast;
  const immediate =
    choice === "invest" && allowed && result
      ? Math.min(result.available, parseCents(immediateInput) ?? 0)
      : 0;
  const assumptions = [years, rate, fee, inflation, downside].every(
    (v) => v !== "" && Number.isFinite(Number(v)),
  );
  function select(kind: ScenarioKind) {
    const next = reset(now, incomes[0]?.key ?? "");
    next.kind = kind;
    if (kind === "raise") next.amount = 20000;
    if (kind === "purchase") {
      const year = Number(now.slice(0, 4)) + Number(now.slice(5, 7) > "09");
      next.date = `${year}-09-15`;
      if (next.date < now) next.date = now;
      next.amount = 200000;
    }
    setMonth(next.date.slice(0, 7));
    setScenario(next);
    setChoice(kind === "invest" ? "invest" : "cash");
    setShare(0);
  }
  const cancellable = schedules(data).filter(
    (bill) =>
      !bill.hidden &&
      !bill.versions.at(-1)?.archived &&
      bill.versions.at(-1)?.recurrence !== "Once",
  );
  return (
    <section className="panel scenarios">
      <div className="panel-head">
        <h2>What-if scenarios</h2>
        <button
          type="button"
          className="outline"
          onClick={() => {
            select("baseline");
            setDebt("");
            setReserve("");
            setRisk("");
            setYears("");
            setRate("4");
            setDownside("-5");
            setFee("0.5");
            setInflation("2");
            setImmediate("");
          }}
        >
          Reset
        </button>
      </div>
      <p className="quiet">
        Changes here are temporary. Planning and payment records stay as entered.
      </p>
      <div className="form-grid">
        <label>
          Scenario
          <select value={scenario.kind} onChange={(e) => select(e.target.value as ScenarioKind)}>
            {presets.map(([kind, label]) => (
              <option key={kind} value={kind}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {scenario.kind !== "baseline" && scenario.kind !== "invest" && (
          <label>
            Start date
            <input
              type="date"
              min={now}
              max={`${shift(now.slice(0, 7), 24)}-01`}
              value={scenario.date}
              onChange={(e) => {
                if (e.target.value) {
                  setScenario({ ...scenario, date: e.target.value });
                  setMonth(e.target.value.slice(0, 7));
                }
              }}
            />
          </label>
        )}
        {(["raise", "loss", "delay"] as ScenarioKind[]).includes(scenario.kind) && (
          <label>
            Income source
            <select
              value={scenario.income}
              onChange={(e) => setScenario({ ...scenario, income: e.target.value })}
            >
              <option value="">Select income</option>
              {incomes.map(({ key, body }) => (
                <option key={key} value={key}>
                  {body.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {scenario.kind === "delay" && (
          <label>
            Delay in days
            <input
              type="number"
              min={1}
              max={120}
              value={scenario.delayDays}
              onChange={(e) =>
                setScenario({
                  ...scenario,
                  delayDays: Math.round(number(e.target.value, 1, 120) || 1),
                })
              }
            />
          </label>
        )}
        {(["raise", "car", "purchase"] as ScenarioKind[]).includes(scenario.kind) && (
          <label>
            {scenario.kind === "raise" ? "Monthly raise (€)" : "Purchase price (€)"}
            <input
              type="number"
              min={0}
              step="0.01"
              value={scenario.amount / 100}
              onChange={(e) =>
                setScenario({
                  ...scenario,
                  amount: Math.round((number(e.target.value, 0, 999999999) || 0) * 100),
                })
              }
            />
          </label>
        )}
        {scenario.kind === "car" && (
          <label>
            Monthly running costs (€)
            <input
              type="number"
              min={0}
              step="0.01"
              value={scenario.monthly / 100}
              onChange={(e) =>
                setScenario({
                  ...scenario,
                  monthly: Math.round((number(e.target.value, 0, 999999999) || 0) * 100),
                })
              }
            />
          </label>
        )}
        {scenario.kind === "cancel" && (
          <fieldset>
            <legend>Select three commitments</legend>
            {cancellable.map((row) => (
              <label className="check" key={row.id}>
                <input
                  type="checkbox"
                  checked={scenario.cancel.includes(row.id)}
                  disabled={scenario.cancel.length === 3 && !scenario.cancel.includes(row.id)}
                  onChange={(e) =>
                    setScenario({
                      ...scenario,
                      cancel: e.target.checked
                        ? [...scenario.cancel, row.id]
                        : scenario.cancel.filter((id) => id !== row.id),
                    })
                  }
                />
                {row.versions.at(-1)?.name}
              </label>
            ))}
            {!scenarioReady && <p className="quiet">{scenario.cancel.length} of 3 chosen.</p>}
          </fieldset>
        )}
        <label>
          Compare month
          <input type="month" value={cashPlanMonth} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <dl className="metrics">
          <div>
            <dt>Monthly capacity in {cashMonth}</dt>
            <dd className={plan.capacity < 0 ? "danger" : ""}>{euro(plan.capacity)}</dd>
          </div>
          <div>
            <dt>Change from current plan</dt>
            <dd>{euro(plan.capacity - comparison.capacity)}</dd>
          </div>
          <div>
            <dt>Lowest spendable balance</dt>
            <dd className={result?.breach ? "danger" : ""}>
              {result ? euro(result.low.balance) : "Incomplete plan"}
            </dd>
          </div>
          <div>
            <dt>Cash runway</dt>
            <dd>
              {result?.runsOut
                ? `Until ${result.runsOut}`
                : result
                  ? `Through ${result.through}`
                  : "—"}
            </dd>
          </div>
        </dl>
        {goals.goals.map((goal) => (
          <p key={goal.key} className="quiet">
            {goal.body.label} ·{" "}
            {goal.remaining === 0
              ? "Funded"
              : goal.finish
                ? `Projected ${goal.finish}`
                : "Finish date unavailable"}
          </p>
        ))}
      </div>
      <h3 className="section-title">Use the monthly remainder</h3>
      <div className="form-grid">
        <label>
          Compare with keeping cash
          <select value={choice} onChange={(e) => setChoice(e.target.value as Choice)}>
            <option value="cash">Keep in cash</option>
            <option value="debt">Pay down debt</option>
            <option value="invest">Invest</option>
          </select>
        </label>
        {choice !== "cash" && !(scenario.kind === "invest" && choice === "invest") && (
          <label>
            Share of available remainder · {share}%
            <input
              type="range"
              min={0}
              max={100}
              value={share}
              onChange={(e) => setShare(e.target.valueAsNumber)}
            />
          </label>
        )}
        {choice === "invest" && (
          <>
            <label>
              Expensive debt still outstanding?
              <select value={debt} onChange={(e) => setDebt(e.target.value)}>
                <option value="">Choose</option>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </label>
            <label>
              Are emergency and bill reserves adequate for your needs?
              <select value={reserve} onChange={(e) => setReserve(e.target.value)}>
                <option value="">Choose</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label>
              Comfort with a hypothetical loss
              <select value={risk} onChange={(e) => setRisk(e.target.value)}>
                <option value="">Choose</option>
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </label>
            <label>
              Years before you need the money
              <input
                type="number"
                min={1}
                max={50}
                value={years}
                onChange={(e) => setYears(e.target.value)}
              />
            </label>
            {!checks && (
              <p className="notice">
                Incomplete plan. Review the cash forecast, debt, reserves, time horizon and risk
                tolerance.
              </p>
            )}
            {checks && !allowed && (
              <p className="notice">
                Investment allocation is €0 while debt, reserves, goal shortfalls or projected cash
                shortages need attention.
              </p>
            )}
          </>
        )}
        <dl className="metrics">
          <div>
            <dt>After priority goals</dt>
            <dd>{euro(goals.residual)}</dd>
          </div>
          <div>
            <dt>Keep as cash each month</dt>
            <dd>{euro(allocation.cash)}</dd>
          </div>
          <div>
            <dt>Extra debt repayment</dt>
            <dd>{euro(allocation.debt)}</dd>
          </div>
          <div>
            <dt>Hypothetical investment each month</dt>
            <dd>{euro(allocation.investment)}</dd>
          </div>
          <div>
            <dt>Maximum cash headroom today after these choices</dt>
            <dd>{result ? euro(result.available) : "—"}</dd>
          </div>
        </dl>
        {choice === "invest" && allowed && result && (
          <>
            <label>
              Optional immediate contribution (€)
              <input
                inputMode="decimal"
                value={immediateInput}
                onChange={(e) => setImmediate(e.target.value)}
              />
            </label>
            {immediateInput && (
              <p className="quiet">
                Hypothetical immediate contribution {euro(immediate)} · projected cash low{" "}
                {euro(result.low.balance - immediate)}.
              </p>
            )}
          </>
        )}
        {choice === "invest" && allowed && allocation.investment > 0 && (
          <details open>
            <summary>Long-term assumptions</summary>
            <div className="pair">
              <label>
                Annual return (%)
                <input
                  type="number"
                  min={-99}
                  max={50}
                  step="0.1"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
              </label>
              <label>
                Downside return (%)
                <input
                  type="number"
                  min={-99}
                  max={50}
                  step="0.1"
                  value={downside}
                  onChange={(e) => setDownside(e.target.value)}
                />
              </label>
              <label>
                Annual fees (%)
                <input
                  type="number"
                  min={0}
                  max={20}
                  step="0.1"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                />
              </label>
              <label>
                Annual inflation (%)
                <input
                  type="number"
                  min={-10}
                  max={30}
                  step="0.1"
                  value={inflation}
                  onChange={(e) => setInflation(e.target.value)}
                />
              </label>
            </div>
            {assumptions &&
              [rate, downside].map((r, i) => {
                const totals = longTerm(
                  allocation.investment,
                  Math.round(number(years, 1, 50)),
                  number(r, -99, 50),
                  number(fee, 0, 20),
                  number(inflation, -10, 30),
                );
                return (
                  <div key={i === 0 ? "base" : "downside"} className="notice">
                    <h3>{i === 0 ? "Return assumption" : "Downside assumption"}</h3>
                    <p>
                      {euro(totals.contributions)} contributed · {euro(totals.gain)} hypothetical
                      gain or loss
                    </p>
                    <p>
                      {euro(totals.nominal)} nominal · {euro(totals.real)} in today’s euros
                    </p>
                  </div>
                );
              })}
            <p className="quiet">
              Monthly deposits at month end, constant returns, percentage fees and inflation.
              Trading costs, taxes, price swings and product-specific charges are omitted. Results
              are hypothetical.
            </p>
          </details>
        )}
        <p className="quiet">
          Cash headroom depends on the inputs and due dates entered.{" "}
          <a
            className="text-link"
            href="https://www.wikifin.be/nl/sparen-en-beleggen/hoe-beleggen-en-risicospreiding/hoeveel-beleggen"
            target="_blank"
            rel="noreferrer"
          >
            Wikifin on investment capacity
          </a>
        </p>
      </div>
    </section>
  );
}
