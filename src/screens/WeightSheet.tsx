import { useId, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../data/AppData';
import { trendAt, trendSeries } from '../lib/calc';
import { addDays, fmtDec, fmtShortDate, parseViNumber } from '../lib/format';
import { ErrorNote } from '../ui/ErrorNote';
import { Sheet } from '../ui/Sheet';

const round1 = (n: number) => Math.round(n * 10) / 10;
/** '' → null (bỏ trống), số hợp lệ → số, còn lại → undefined (sai) */
const optional = (s: string): number | null | undefined => (s.trim() === '' ? null : (parseViNumber(s) ?? undefined));
const show = (n: number | null | undefined) => (n == null ? '' : fmtDec(n, Number.isInteger(n) ? 0 : 1));

/** Nhập cân buổi sáng (và số đo vòng bụng/cổ nếu muốn) cho một ngày. */
export function WeightSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const { weights, measurements, today, actions } = useApp();
  const kgId = useId();
  const existing = weights.find((w) => w.date === date) ?? null;
  const prev = useMemo(
    () => weights.filter((w) => w.date < date).sort((a, b) => a.date.localeCompare(b.date)).pop() ?? null,
    [weights, date],
  );
  const sameDay = measurements.find((m) => m.date === date) ?? null;
  const lastMeasure = useMemo(
    () => measurements.filter((m) => m.date <= date).sort((a, b) => a.date.localeCompare(b.date)).pop() ?? null,
    [measurements, date],
  );

  const [text, setText] = useState(existing ? fmtDec(existing.kg) : '');
  const [waist, setWaist] = useState(show(sameDay?.waistCm));
  const [neck, setNeck] = useState(show(sameDay?.neckCm));
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const kg = parseViNumber(text);
  const step = (d: number) => setText(fmtDec(round1((kg ?? prev?.kg ?? 60) + d)));
  const trend = useMemo(() => {
    if (kg === null) return null;
    return trendAt(trendSeries([...weights.filter((w) => w.date !== date), { date, kg: round1(kg) }]), date);
  }, [weights, date, kg]);

  const save = async () => {
    setError(null);
    if (kg === null || kg < 30 || kg > 250) {
      setError('Nhập cân nặng hợp lệ, vd 67,4');
      return;
    }
    const w = optional(waist);
    const n = optional(neck);
    if (w === undefined || n === undefined || (w !== null && (w < 40 || w > 200)) || (n !== null && (n < 20 || n > 80))) {
      setError('Số đo chưa đúng, vd vòng bụng 89, vòng cổ 37');
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await actions.saveWeight({ date, kg: round1(kg) });
      const changed = w !== (sameDay?.waistCm ?? null) || n !== (sameDay?.neckCm ?? null);
      if (changed) await actions.saveMeasurement({ date, waistCm: w, neckCm: n });
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await actions.deleteWeight(date);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };

  const isToday = date === today;
  let note = null;
  if (kg !== null && trend !== null) {
    const diff = prev ? round1(kg - prev.kg) : 0;
    const night = prev?.date === addDays(date, -1);
    const why =
      diff <= -0.5
        ? ` Đừng vội mừng: chênh ${fmtDec(-diff)} kg${night ? ' trong 1 đêm' : ''} chủ yếu là nước.`
        : diff >= 0.5
          ? ` Đừng lo: tăng ${fmtDec(diff)} kg${night ? ' qua 1 đêm' : ''} chủ yếu là nước (ăn mặn, nhiều carb, ngủ ít).`
          : '';
    note = (
      <p className="note">
        {prev && `${night ? 'Hôm qua' : `Ngày ${fmtShortDate(prev.date)}`} ${fmtDec(prev.kg)} → ${isToday ? 'hôm nay' : 'ngày này'} ${fmtDec(kg)}.`}
        {why} App chỉ tính theo đường xu hướng (<b>{fmtDec(trend)} kg</b>).
      </p>
    );
  }

  return (
    <Sheet
      title={isToday ? 'Cân sáng nay' : `Cân ngày ${fmtShortDate(date)}`}
      aside={<span className="small muted">sau vệ sinh, trước ăn</span>}
      onClose={onClose}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="stepper">
          <button type="button" aria-label="Giảm 0,1 kg" onClick={() => step(-0.1)}>
            −
          </button>
          <div className="grow">
            <label htmlFor={kgId} className="sr-only">
              Cân nặng (kg)
            </label>
            <input
              id={kgId}
              className="big-input num"
              inputMode="decimal"
              autoComplete="off"
              placeholder={prev ? fmtDec(prev.kg) : '67,4'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              data-autofocus
            />
            <div className="unit" aria-hidden="true">
              kg
            </div>
          </div>
          <button type="button" className="plus" aria-label="Tăng 0,1 kg" onClick={() => step(0.1)}>
            +
          </button>
        </div>
        {note}
        <fieldset className="stack-sm plain">
          <legend className="small muted">Số đo tuần này (không bắt buộc)</legend>
          <div className="field-grid">
            <label className="field">
              Vòng bụng (cm)
              <input
                inputMode="decimal"
                value={waist}
                placeholder={lastMeasure?.waistCm != null ? `vd ${show(lastMeasure.waistCm)}` : 'vd 89'}
                onChange={(e) => setWaist(e.target.value)}
              />
            </label>
            <label className="field">
              Vòng cổ (cm)
              <input
                inputMode="decimal"
                value={neck}
                placeholder={lastMeasure?.neckCm != null ? `vd ${show(lastMeasure.neckCm)}` : 'vd 37'}
                onChange={(e) => setNeck(e.target.value)}
              />
            </label>
          </div>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {failed && <ErrorNote onRetry={() => void save()} />}
        <button type="submit" className="btn btn-dark btn-big btn-block" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu'}
        </button>
        {existing && (
          <button type="button" className="btn btn-ghost btn-small danger" onClick={() => void remove()} disabled={busy}>
            Xoá số cân ngày này
          </button>
        )}
      </form>
    </Sheet>
  );
}
