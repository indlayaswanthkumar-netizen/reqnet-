import { formatNumber } from '../utils/formatters';

export interface ChartSeriesItem {
  label: string;
  value: number;
  secondaryValue?: number;
  color?: string;
}

export function HorizontalBarChart({
  title,
  subtitle,
  items,
  unit = '',
}: {
  title: string;
  subtitle?: string;
  items: ChartSeriesItem[];
  unit?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => Math.max(i.value, i.secondaryValue ?? 0)));

  return (
    <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      </div>
      {items.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-400">No operational records available.</p>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => {
            const pct = Math.min(100, Math.round((item.value / maxVal) * 100));
            return (
              <div key={item.label}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-slate-200">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-300 shrink-0">
                    {formatNumber(item.value)}
                    {unit ? ` ${unit}` : ''}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-sm bg-[#070D19]">
                  <div
                    className="h-full rounded-sm transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: item.color ?? '#06B6D4',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DonutBreakdownChart({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle?: string;
  items: ChartSeriesItem[];
}) {
  const total = items.reduce((acc, i) => acc + i.value, 0);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      </div>
      {total === 0 ? (
        <p className="py-8 text-center text-xs text-slate-400">No operational records available.</p>
      ) : (
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="#070D19"
                strokeWidth="12"
              />
              {items.map((item) => {
                const segLen = (item.value / total) * circumference;
                const segOffset = offset;
                offset += segLen;
                return (
                  <circle
                    key={item.label}
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke={item.color ?? '#06B6D4'}
                    strokeWidth="12"
                    strokeDasharray={`${segLen} ${circumference - segLen}`}
                    strokeDashoffset={-segOffset}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-lg font-semibold tabular-nums text-white">
                {formatNumber(total)}
              </span>
              <span className="text-[11px] text-slate-400">Total</span>
            </div>
          </div>

          <div className="w-full flex-1 space-y-2">
            {items.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-xs"
                    style={{ backgroundColor: item.color ?? '#06B6D4' }}
                  />
                  <span className="truncate text-slate-300">{item.label}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-200 shrink-0">
                  {formatNumber(item.value)} ({Math.round((item.value / total) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
