import { addDays, fmtDayLabel, weekdayOf } from '../lib/format';
import { Icon } from './icons';

const SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Thứ Hai của tuần chứa ngày này */
export const mondayOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));

/** Dải 7 ngày (thứ Hai → Chủ Nhật) của tuần đang xem; không chọn được ngày tương lai. */
export function WeekStrip({ date, today, minDate, logged, onPick }: {
  date: string;
  today: string;
  minDate: string;
  logged: Set<string>;
  onPick: (d: string) => void;
}) {
  const start = mondayOf(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const later = addDays(date, 7);
  return (
    <nav className="week-strip" aria-label="Các ngày trong tuần">
      <button
        type="button"
        className="week-step"
        aria-label="Tuần trước"
        disabled={addDays(start, -1) < minDate}
        onClick={() => onPick(addDays(date, -7) < minDate ? minDate : addDays(date, -7))}
      >
        <Icon name="back" size={16} />
      </button>
      <div className="week-days">
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            className={`week-day${d === today ? ' is-today' : ''}`}
            aria-label={fmtDayLabel(d)}
            aria-current={d === date ? 'date' : undefined}
            disabled={d > today || d < minDate}
            onClick={() => onPick(d)}
          >
            <span className="week-wd">{SHORT[i]}</span>
            <span className="week-n">{Number(d.slice(8, 10))}</span>
            <span className={`week-dot${logged.has(d) ? ' on' : ''}`} aria-hidden="true" />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="week-step"
        aria-label="Tuần sau"
        disabled={addDays(start, 7) > today}
        onClick={() => onPick(later > today ? today : later)}
      >
        <Icon name="next" size={16} />
      </button>
    </nav>
  );
}
