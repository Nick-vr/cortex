export function Still() {
  return (
    <svg aria-hidden="true" viewBox="-110 -210 220 420">
      <defs>
        <linearGradient id="ice" x2="0.88" y2="0.65">
          <stop stopColor="#adeaf6" />
          <stop offset=".14" stopColor="#32748d" />
          <stop offset=".4" stopColor="#072637" />
          <stop offset=".8" stopColor="#020e17" />
          <stop offset="1" stopColor="#54d8f6" />
        </linearGradient>
        <linearGradient id="rim">
          <stop stopColor="#8debff" />
          <stop offset=".4" stopColor="#17445b" />
          <stop offset=".85" stopColor="#77c8ea" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
      </defs>
      {[-3, -1, 1, 3].map((i) => (
        <g key={i} transform={`translate(${i * 14 + 12} ${i * 8}) skewY(-26)`}>
          <rect
            x="-47"
            y="-155"
            width="94"
            height="310"
            rx="6"
            fill="url(#ice)"
            fillOpacity=".72"
            stroke="url(#rim)"
            strokeWidth="2"
          />
          <rect
            x="-44"
            y="-152"
            width="88"
            height="304"
            rx="4"
            stroke="#90d5f1"
            strokeOpacity=".36"
            fill="none"
          />
        </g>
      ))}
    </svg>
  );
}
