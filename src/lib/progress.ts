/** Tính toán cho màn Tiến độ: tuần kế hoạch, ngày check-in, bảng theo tuần, cảnh báo nhẹ, dự báo có tính Tết. */
import type { Checkin, Day, Entry } from '../data/types';
import { adaptiveTdee, forecastDate, trendAt, type AdaptiveInput, type TrendRow } from './calc';
import { addDays, daysBetween, weekdayOf } from './format';

/** Mùng 1 Tết các năm tới: tuần Tết ăn mức duy trì nên dự báo lùi thêm 1 tuần. */
export const TET_DATES = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03'];

/** Tuần thứ mấy của kế hoạch; tuần 1 bắt đầu từ ngày bắt đầu. */
export function planWeek(startDate: string, date: string): number {
  return Math.floor(daysBetween(startDate, date) / 7) + 1;
}

/** Ngày check-in gần nhất ≤ today, đúng thứ đã chọn (0 = Chủ Nhật). */
export function checkinDayFor(today: string, weekday: number): string {
  return addDays(today, -((weekdayOf(today) - weekday + 7) % 7));
}

function dayTotals(entries: Entry[]): Map<string, { kcal: number; protein: number }> {
  const totals = new Map<string, { kcal: number; protein: number }>();
  for (const e of entries) {
    const t = totals.get(e.date) ?? { kcal: 0, protein: 0 };
    t.kcal += e.macros.kcal;
    t.protein += e.macros.protein;
    totals.set(e.date, t);
  }
  return totals;
}

/**
 * Cần thêm bao nhiêu ngày log đủ (và cân) nữa thì check-in chạy được: thử giả định từ hôm nay
 * mỗi ngày đều log đủ, có cân, chế độ bình thường. 0 = chạy được ngay; null = quá 60 ngày.
 */
export function checkinDaysNeeded(input: AdaptiveInput): number | null {
  const days = new Map(input.days.map((d) => [d.date, d]));
  const rows = new Map(input.trend.map((r) => [r.date, r]));
  const last = trendAt(input.trend, input.today) ?? input.trend.at(-1)?.trend ?? 0;
  for (let k = 0; k <= 60; k++) {
    if (k > 0) {
      const date = addDays(input.today, k - 1);
      days.set(date, { date, trained: days.get(date)?.trained ?? false, complete: true, mode: 'normal' });
      const row = rows.get(date);
      if (!row || row.kg === null) rows.set(date, { date, kg: row?.trend ?? last, trend: row?.trend ?? last });
    }
    const trend = [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
    if (adaptiveTdee({ ...input, days: [...days.values()], trend, today: addDays(input.today, k) }).ok) return k;
  }
  return null;
}

export interface WeekRow {
  week: number;
  from: string;
  to: string;
  /** Số ngày đã tính của tuần (tuần đang chạy: tới hôm qua, hoặc hôm nay nếu đã log đủ) */
  length: number;
  complete: number;
  avgKcal: number | null;
  avgProtein: number | null;
  trendFrom: number | null;
  trendTo: number | null;
  /** TDEE thật từ check-in làm cuối tuần này */
  tdee: number | null;
}

/**
 * Bảng theo tuần kế hoạch, tuần mới nhất trước. Tuần đang chạy tính tới hôm qua (tới hôm nay nếu đã bấm log đủ)
 * và chỉ hiện khi đã có ngày ghi bữa. Trung bình tính trên các ngày log đủ; tuần chưa có ngày nào log đủ thì tính trên các ngày đã ghi.
 */
export function weekRows(input: {
  startDate: string;
  today: string;
  days: Day[];
  entries: Entry[];
  trend: TrendRow[];
  checkins: Checkin[];
}): WeekRow[] {
  const { startDate, today, trend } = input;
  if (today < startDate) return [];
  const totals = dayTotals(input.entries);
  const complete = new Set(input.days.filter((d) => d.complete).map((d) => d.date));
  const current = planWeek(startDate, today);
  const out: WeekRow[] = [];
  for (let week = current; week >= 1; week--) {
    const from = addDays(startDate, (week - 1) * 7);
    const to = addDays(from, 6);
    // Hôm nay chỉ tính khi đã bấm "log đủ"; tuần đang chạy hiện khi đã có ngày ghi bữa
    const last = to < today ? to : complete.has(today) ? today : addDays(today, -1);
    const dates: string[] = [];
    for (let d = from; d <= last; d = addDays(d, 1)) dates.push(d);
    const logged = dates.filter((d) => totals.has(d));
    if (week === current && logged.length === 0) continue;
    const done = dates.filter((d) => complete.has(d));
    const basis = done.length ? done : logged;
    const avg = (key: 'kcal' | 'protein') =>
      basis.length ? Math.round(basis.reduce((s, d) => s + (totals.get(d)?.[key] ?? 0), 0) / basis.length) : null;
    const checkin = input.checkins.find((c) => {
      const end = addDays(c.weekStart, -1);
      return end >= from && end <= to;
    });
    out.push({
      week,
      from,
      to,
      length: dates.length,
      complete: done.length,
      avgKcal: avg('kcal'),
      avgProtein: avg('protein'),
      trendFrom: trendAt(trend, from) ?? trend.find((r) => r.date >= from && r.date <= last)?.trend ?? null,
      trendTo: trendAt(trend, last),
      tdee: checkin?.tdee ?? null,
    });
  }
  return out;
}

export type ProgressWarning = 'fast_loss' | 'low_protein' | 'plateau';

/** Cảnh báo nhẹ (spec §6): nhắc, không chặn. */
export function progressWarnings(input: { today: string; trend: TrendRow[]; entries: Entry[]; days: Day[] }): ProgressWarning[] {
  const { today, trend } = input;
  const out: ProgressWarning[] = [];
  const now = trendAt(trend, today);
  const week1 = trendAt(trend, addDays(today, -7));
  const week2 = trendAt(trend, addDays(today, -14));
  if (now !== null && week1 !== null && week2 !== null && week1 - now > 0.01 * week1 && week2 - week1 > 0.01 * week2) {
    out.push('fast_loss');
  }
  const totals = dayTotals(input.entries);
  const lastThree = [1, 2, 3].map((n) => totals.get(addDays(today, -n)));
  if (lastThree.every((t) => t !== undefined && t.protein < 100)) out.push('low_protein');
  const week3 = trendAt(trend, addDays(today, -21));
  if (now !== null && week3 !== null && Math.abs(now - week3) < 0.2) {
    const complete = new Set(input.days.filter((d) => d.complete).map((d) => d.date));
    let n = 0;
    for (let i = 1; i <= 21; i++) if (complete.has(addDays(today, -i))) n++;
    if (n >= 0.85 * 21) out.push('plateau');
  }
  return out;
}

/** Ngày dự kiến chạm cân mục tiêu, cộng 1 tuần cho mỗi Tết nằm trước ngày đó. */
export function forecastWithTet(
  trendNow: number,
  goalKg: number,
  rateKgPerWeek: number | null,
  today: string,
): { date: string | null; tet: boolean } {
  const date = forecastDate(trendNow, goalKg, rateKgPerWeek, today);
  if (date === null || date === today) return { date, tet: false };
  const tets = TET_DATES.filter((t) => t >= today && t <= date).length;
  return { date: addDays(date, 7 * tets), tet: tets > 0 };
}
