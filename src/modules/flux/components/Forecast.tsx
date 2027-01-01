import type { cashForecast, forecastRequirements } from "../lib/budget";
import { euro, fullDate, monthName, shortDate } from "../lib/expenses";

export function ForecastSparkline({
  forecast,
  className = "sparkline",
}: {
  forecast: NonNullable<ReturnType<typeof cashForecast>>;
  className?: string;
}) {
  const values = [forecast.balance, ...forecast.months.map((m) => m.lowest.balance)];
  const min = Math.min(forecast.floor, ...values);
  const max = Math.max(forecast.floor, ...values, min + 100);
  const span = max - min || 1;
  const w = 136;
  const h = 44;
  const pad = 4;
  const yOf = (v: number) => pad + (1 - (v - min) / span) * (h - pad * 2);
  const coords = values.map((v, i) => ({
    x: pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2),
    y: yOf(v),
  }));
  const line = coords
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${coords.at(-1)?.x.toFixed(1)} ${h} L${coords[0]?.x.toFixed(1)} ${h} Z`;
  const floorY = yOf(forecast.floor);
  const stroke = forecast.breach ? "#fb7185" : "#fbbf24";

  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        <linearGradient id="flux-spark-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#flux-spark-grad)" />
      <line
        x1={pad}
        y1={floorY}
        x2={w - pad}
        y2={floorY}
        stroke="#34d399"
        strokeWidth="1"
        strokeDasharray="3 3"
        strokeOpacity="0.55"
      />
      <path
        d={line}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Forecast({
  forecast,
  requirements,
}: {
  forecast: ReturnType<typeof cashForecast>;
  requirements?: ReturnType<typeof forecastRequirements>;
}) {
  if (!forecast)
    return (
      <section className="panel">
        <div className="panel-head">
          <h2>12-month cash forecast</h2>
          <span className="pill amber">Setup needed</span>
        </div>
        {requirements && requirements.missing.length > 0 ? (
          <ul className="setup-checklist">
            {requirements.missing.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        ) : (
          <p className="quiet">
            Add your spendable balance, cash floor and a confirmed monthly income to activate the
            forecast.
          </p>
        )}
      </section>
    );
  return (
    <section className="panel forecast">
      <div className="panel-head">
        <h2>12-month cash forecast</h2>
        <span className={`pill pill-dot ${forecast.breach ? "danger" : "ok"}`}>
          {forecast.breach ? "Below floor" : "Safe"}
        </span>
      </div>
      <dl className="mini-grid">
        <div className="mini-stat">
          <dt>Spendable balance today</dt>
          <dd>{euro(forecast.balance)}</dd>
        </div>
        <div className="mini-stat">
          <dt>Cash above the floor</dt>
          <dd className={forecast.breach ? "danger" : "amber"}>{euro(forecast.available)}</dd>
        </div>
        <div className="mini-stat">
          <dt>Lowest before payday · {shortDate(forecast.nextLow.date)}</dt>
          <dd className={forecast.nextLow.balance < forecast.floor ? "danger" : ""}>
            {euro(forecast.nextLow.balance)}
          </dd>
        </div>
        <div className="mini-stat">
          <dt>Lowest in 12m · {shortDate(forecast.low.date)}</dt>
          <dd className={forecast.low.balance < forecast.floor ? "danger" : ""}>
            {euro(forecast.low.balance)}
          </dd>
        </div>
      </dl>
      {forecast.breach && (
        <p className="notice danger-box" style={{ marginBottom: 8 }}>
          Below cash floor on {fullDate(forecast.breach)}
          {forecast.runsOut ? ` · cash runs out on ${fullDate(forecast.runsOut)}` : ""}.
        </p>
      )}
      <details>
        <summary>Monthly balances and gross debits</summary>
        <div className="forecast-table">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Bills</th>
                <th>Low</th>
                <th>Closing</th>
              </tr>
            </thead>
            <tbody>
              {forecast.months.map((row) => (
                <tr key={row.month}>
                  <th scope="row">{monthName(row.month, true)}</th>
                  <td>{euro(row.grossBills)}</td>
                  <td className={row.lowest.balance < forecast.floor ? "danger" : ""}>
                    {euro(row.lowest.balance)}
                  </td>
                  <td>{euro(row.closing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="quiet" style={{ marginTop: 8 }}>
          Same-day debits come before expected credits. Gross bill debits include reserve-funded
          amounts. The cash balance reflects only what leaves spendable cash.
        </p>
      </details>
    </section>
  );
}
