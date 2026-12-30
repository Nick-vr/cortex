import { lazy, Suspense, useState } from "react";
import { RenderBoundary, webgl } from "@/shared/components/RenderBoundary";
import { euro, monthName, payments, shift, sum, summary, today } from "../lib/expenses";
import { useLedger } from "./Layout";

const Donut = lazy(() => import("../components/Donut"));
const palette = ["#ffab3d", "#eb6828", "#fcd895", "#a84713", "#f69057", "#ffcf4e", "#bf7540"];
export function Insights() {
  const { month, data, select } = useLedger();
  return <Report key={month} month={month} data={data} select={select} />;
}
function Report({
  month,
  data,
  select,
}: Pick<ReturnType<typeof useLedger>, "month" | "data" | "select">) {
  const [selected, choose] = useState("");
  const [gl, setGl] = useState(webgl);
  const { total, paid, rows, annual, monthly, previous, categories } = summary(data, month);
  const parts = categories.map(([name, amount], i) => ({
    name,
    amount,
    color: palette[i % palette.length],
  }));
  const history = Array.from({ length: 6 }, (_, i) => shift(month, i - 5)).map((m) => ({
    m,
    value: sum(payments(data, m)),
  }));
  const max = Math.max(1, ...history.map((e) => e.value));
  const upcoming = rows.filter((p) => !p.paid && p.due >= today());
  return (
    <section className="report">
      <h2>Due by category</h2>
      {!!total && gl && (
        <div className="donut" aria-hidden="true">
          <RenderBoundary onFail={() => setGl(false)}>
            <Suspense fallback={null}>
              <Donut
                parts={parts}
                selected={selected}
                choose={choose}
                reduced={matchMedia("(prefers-reduced-motion: reduce)").matches}
              />
            </Suspense>
          </RenderBoundary>
        </div>
      )}
      {parts.map(({ name, color, amount }) => (
        <button
          type="button"
          className="entry"
          key={name}
          aria-pressed={selected === name}
          onClick={() => choose(selected === name ? "" : name)}
        >
          <i style={{ background: color }} />
          <span>{name}</span>
          {euro(amount)}
        </button>
      ))}
      {selected &&
        rows
          .filter((p) => p.category === selected)
          .map((p) => (
            <p className="line" key={p.id + p.due}>
              {p.name} · {p.due.slice(-2)} <b>{euro(p.amount)}</b>
            </p>
          ))}
      <div className="line">
        Scheduled total<b>{euro(total)}</b>
      </div>
      <div className="line">
        Paid<b>{euro(paid)}</b>
      </div>
      <div className="line">
        Outstanding<b>{euro(total - paid)}</b>
      </div>
      <div className="line">
        Change vs {monthName(shift(month, -1), true)}
        <b>
          {total > previous ? "+" : ""}
          {euro(total - previous)}
        </b>
      </div>
      <h2>Recurring estimates</h2>
      <p>Based on active schedules at month end, with 52 weekly payments per year.</p>
      <div className="line">
        Monthly equivalent<b>{euro(monthly)}</b>
      </div>
      <div className="line">
        Annual equivalent<b>{euro(annual)}</b>
      </div>
      <h2>Six-month trend</h2>
      {history.map(({ m, value }) => (
        <button key={m} type="button" className="bar" onClick={() => select(m)}>
          <span>{monthName(m, true)}</span>
          <i style={{ width: `${(100 * value) / max}%` }} />
          {euro(value)}
        </button>
      ))}
      <h2>Upcoming this month</h2>
      {upcoming.length ? (
        upcoming.map((p) => (
          <div className="line" key={p.id + p.due}>
            {p.due.slice(-2)} · {p.name}
            <b>{euro(p.amount)}</b>
          </div>
        ))
      ) : (
        <p>No upcoming payments</p>
      )}
    </section>
  );
}
