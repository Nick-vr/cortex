export function Still() {
  return (
    <svg aria-hidden="true" viewBox="-110 -210 220 420">
      <defs>
        <linearGradient id="gold" x2=".95" y2=".3">
          <stop stopColor="#fff4b3" />
          <stop offset=".14" stopColor="#b8640c" />
          <stop offset=".47" stopColor="#311400" />
          <stop offset=".9" stopColor="#9b4400" />
          <stop offset="1" stopColor="#ffde88" />
        </linearGradient>
      </defs>
      {[3, 1, -1, -3].map((i) => (
        <g key={i} transform={`translate(0 ${i * 52}) rotate(${i * 6 - 7})`}>
          <ellipse rx="91" ry="33" cy="7" stroke="#ff980d" fill="url(#gold)" />
          <ellipse
            rx="91"
            ry="33"
            stroke="#ffcf7e"
            strokeWidth="1.7"
            fill="url(#gold)"
            fillOpacity=".85"
          />
          <ellipse rx="87" ry="30" fill="none" stroke="#ffd679" opacity=".4" />
        </g>
      ))}
    </svg>
  );
}
