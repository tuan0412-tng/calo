import type { ReactNode } from 'react';
import type { Macros } from '../data/types';
import { fmtInt } from '../lib/format';

const R = 56;
const C = 2 * Math.PI * R;

/** Vòng calo: phần đã ăn trên mục tiêu; số ở giữa do nơi dùng quyết định. */
export function Ring({ value, max, label, over = false, children }: {
  value: number;
  max: number;
  label: string;
  over?: boolean;
  children: ReactNode;
}) {
  const frac = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className={`ring${over ? ' over' : ''}`}>
      <svg role="img" aria-label={label} viewBox="0 0 132 132">
        <circle className="ring-track" cx="66" cy="66" r={R} />
        {frac > 0 && (
          <circle
            className="ring-fill"
            cx="66"
            cy="66"
            r={R}
            strokeDasharray={`${(frac * C).toFixed(1)} ${C.toFixed(1)}`}
            transform="rotate(-90 66 66)"
          />
        )}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

/** Thanh tiến độ; số liệu luôn được ghi bằng chữ bên cạnh nên thanh ẩn với trình đọc màn hình. */
export function Bar({ value, max, kind = '' }: { value: number; max: number; kind?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={`bar ${kind}`.trim()} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** kcal · Protein · Carb · Fat của một món / một lần ghi */
export function MacroRow({ m }: { m: Macros }) {
  return (
    <div className="macro-row">
      <div>
        <b className="num">{fmtInt(m.kcal)}</b>
        <span>kcal</span>
      </div>
      <div>
        <b className="num protein">{fmtInt(m.protein)}</b>
        <span>Protein g</span>
      </div>
      <div>
        <b className="num">{fmtInt(m.carb)}</b>
        <span>Carb g</span>
      </div>
      <div>
        <b className="num">{fmtInt(m.fat)}</b>
        <span>Fat g</span>
      </div>
    </div>
  );
}
