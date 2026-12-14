import type { TrendRow } from '../lib/calc';
import { daysBetween } from '../lib/format';

const W = 330;
const H = 130;
const PAD = 8;

/** Chấm là số cân thật, đường là xu hướng. */
export function TrendChart({ rows, from, to }: { rows: TrendRow[]; from: string; to: string }) {
  const shown = rows.filter((r) => r.date >= from && r.date <= to);
  if (shown.length === 0) return <p className="small muted">Chưa có số cân để vẽ biểu đồ.</p>;
  const values = shown.flatMap((r) => (r.kg === null ? [r.trend] : [r.trend, r.kg]));
  const lo = Math.min(...values) - 0.3;
  const hi = Math.max(...values) + 0.3;
  const span = Math.max(1, daysBetween(from, to));
  const x = (d: string) => PAD + (daysBetween(from, d) / span) * (W - 2 * PAD);
  const y = (kg: number) => PAD + ((hi - kg) / (hi - lo)) * (H - 2 * PAD);
  const line = shown.map((r, i) => `${i ? 'L' : 'M'}${x(r.date).toFixed(1)} ${y(r.trend).toFixed(1)}`).join(' ');
  const delta = shown[shown.length - 1].trend - shown[0].trend;
  const dir = delta < -0.05 ? 'xu hướng giảm' : delta > 0.05 ? 'xu hướng tăng' : 'xu hướng đi ngang';
  return (
    <svg className="trend-chart" role="img" aria-label={`Biểu đồ cân nặng: ${dir}`} viewBox={`0 0 ${W} ${H}`}>
      {shown.map((r) =>
        r.kg === null ? null : <circle key={r.date} className="trend-dot" cx={x(r.date).toFixed(1)} cy={y(r.kg).toFixed(1)} r="2.6" />,
      )}
      <path className="trend-line" d={line} />
    </svg>
  );
}
