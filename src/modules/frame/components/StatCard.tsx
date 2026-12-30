import type { ReactNode } from "react";

/** Entertainment-style statistic tile used across the Profile screen. */
export function StatCard({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: string | number;
  label: string;
}) {
  return (
    <div className="flex min-h-[112px] flex-col justify-between rounded-[18px] bg-card p-3.5 ring-1 ring-line">
      <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-accent-soft text-accent-hi">
        {icon}
      </div>
      <div>
        <p className="text-[24px] font-bold leading-none tracking-[-0.02em] text-ink">{value}</p>
        <p className="mt-1 text-[11px] leading-tight text-ink-mute">{label}</p>
      </div>
    </div>
  );
}
