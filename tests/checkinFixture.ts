import { addDays } from '../src/lib/format';
import type { Backup, Day, Entry, Weight } from '../src/data/types';

/** Kế hoạch bắt đầu Thứ Hai 14/12/2026; check-in Thứ Hai 04/01/2027 (giống ví dụ trong spec §4B.9). */
export const START = '2026-12-14';

/**
 * Cân sao cho đường xu hướng (EMA α = 0,1) đi đúng đường thẳng: 68 → 67,2 (14–20/12), rồi 67,2 → 66,6 (21/12–03/01).
 * Ăn 21/12–03/01, ngày nào cũng "log đủ": xen kẽ 1.900 / 1.800 kcal (TB 1.850), protein 114 / 110 (TB 112).
 * `until` cắt dữ liệu ở một ngày sớm hơn (vd 30/12 cho trường hợp mới có 10 ngày).
 */
export function checkinData(opts: { until?: string } = {}): Omit<Backup, 'version' | 'exportedAt'> {
  const until = opts.until ?? '2027-01-03';
  const target: { date: string; trend: number }[] = [];
  for (let i = 0; i <= 6; i++) target.push({ date: addDays(START, i), trend: 68 - (0.8 * i) / 6 });
  for (let i = 1; i <= 14; i++) target.push({ date: addDays('2026-12-20', i), trend: 67.2 - (0.6 * i) / 14 });

  const weights: Weight[] = target.map((t, i) => ({
    date: t.date,
    kg: i === 0 ? t.trend : target[i - 1].trend + 10 * (t.trend - target[i - 1].trend),
  }));

  const days: Day[] = [];
  const entries: Entry[] = [];
  for (let i = 0; i < 14; i++) {
    const date = addDays('2026-12-21', i);
    days.push({ date, trained: false, complete: true, mode: 'normal' });
    entries.push({
      id: `00000000-0000-4000-9000-${String(i + 1).padStart(12, '0')}`,
      date, meal: 'lunch', foodId: null, name: 'Cơm nhà', unitLabel: '1 phần', qty: 1, addOns: [],
      macros: { kcal: i % 2 ? 1800 : 1900, protein: i % 2 ? 110 : 114, carb: 0, fat: 0 },
      createdAt: `${date}T05:00:00.000Z`,
    });
  }

  return {
    profile: {
      sex: 'male', birthYear: 2004, heightCm: 164, goalKg: 60, activity: 1.465, rate: 'medium',
      targets: { kcal: 1800, protein: 130, carb: 195, fat: 55 }, tdee: 2300, checkinWeekday: 1,
      reminders: [], goalWaistCm: 82, startDate: START,
    },
    foods: [],
    entries: entries.filter((e) => e.date <= until),
    weights: weights.filter((w) => w.date <= until),
    measurements: [{ date: '2027-01-03', waistCm: 89, neckCm: 37 }].filter((m) => m.date <= until),
    days: days.filter((d) => d.date <= until),
    checkins: [],
  };
}
