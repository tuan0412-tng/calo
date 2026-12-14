import { useState } from 'react';
import { parseViNumber } from '../lib/format';

const CHIPS = [0.5, 1, 1.5, 2];
const num = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const chipLabel = (c: number) => (c === 0.5 ? '½' : num.format(c));

/**
 * Khẩu phần: ½ · 1 · 1,5 · 2 · Khác. "Khác" mở ô gõ số phần, và ô gram nếu biết 1 phần nặng bao nhiêu.
 * qty = null nghĩa là đang gõ dở / không hợp lệ.
 */
export function ServingPicker({ qty, onChange, gramsPerUnit = null }: {
  qty: number | null;
  onChange: (q: number | null) => void;
  gramsPerUnit?: number | null;
}) {
  const [custom, setCustom] = useState<string | null>(() => (qty !== null && !CHIPS.includes(qty) ? num.format(qty) : null));
  const [grams, setGrams] = useState(() =>
    custom !== null && qty !== null && gramsPerUnit ? num.format(Math.round(qty * gramsPerUnit)) : '',
  );

  const openCustom = () => {
    const start = qty ?? 1;
    setCustom(num.format(start));
    setGrams(gramsPerUnit ? num.format(Math.round(start * gramsPerUnit)) : '');
  };
  const onPortions = (v: string) => {
    setCustom(v);
    const q = parseViNumber(v);
    setGrams(q !== null && gramsPerUnit ? num.format(Math.round(q * gramsPerUnit)) : '');
    onChange(q);
  };
  const onGrams = (v: string) => {
    setGrams(v);
    const g = parseViNumber(v);
    const q = g !== null && gramsPerUnit ? Math.round((g / gramsPerUnit) * 100) / 100 : null;
    setCustom(q !== null ? num.format(q) : '');
    onChange(q);
  };

  return (
    <div className="stack-sm">
      <span className="small muted">Khẩu phần</span>
      <div className="serving">
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={custom === null && qty === c}
            onClick={() => {
              setCustom(null);
              onChange(c);
            }}
          >
            {chipLabel(c)}
          </button>
        ))}
        <button type="button" aria-pressed={custom !== null} onClick={openCustom}>
          Khác
        </button>
      </div>
      {custom !== null && (
        <div className="field-grid">
          <label className="field">
            Số phần
            <input inputMode="decimal" value={custom} onChange={(e) => onPortions(e.target.value)} />
          </label>
          {gramsPerUnit ? (
            <label className="field">
              Gram
              <input inputMode="decimal" value={grams} onChange={(e) => onGrams(e.target.value)} />
            </label>
          ) : null}
        </div>
      )}
    </div>
  );
}
