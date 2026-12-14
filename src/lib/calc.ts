/** Các công thức ở mục 6 của spec. Hàm thuần, không đụng tới dữ liệu lưu trữ. */
import type { Activity, Day, DayMode, Entry, Macros, Rate, Sex, Weight } from '../data/types';
import { addDays, daysBetween, localDateKey } from './format';

export const DEFICIT: Record<Rate, number> = { slow: 300, medium: 500, fast: 750 };
export const MIN_KCAL = 1500;
/** Năng lượng của 1 kg mỡ cơ thể (đã đơn giản hoá) */
export const KCAL_PER_KG = 7700;

const roundTo = (x: number, step: number) => Math.round(x / step) * step;

export interface TargetInput {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  goalKg: number;
  activity: Activity;
  rate: Rate;
}

/** Carb lấp phần calo còn lại sau protein và fat, làm tròn 5 g, không âm. */
export function carbFor(kcal: number, protein: number, fat: number): number {
  return Math.max(0, roundTo((kcal - protein * 4 - fat * 9) / 4, 5));
}

/** Calo mục tiêu cho một tốc độ giảm khi đã biết TDEE (vd TDEE thật từ check-in): làm tròn 50, không dưới 1.500. */
export function kcalForRate(tdee: number, rate: Rate): number {
  return Math.max(MIN_KCAL, roundTo(tdee - DEFICIT[rate], 50));
}

export function computeTargets(p: TargetInput, today: Date): { bmr: number; tdee: number; targets: Macros } {
  const age = Number(localDateKey(today).slice(0, 4)) - p.birthYear;
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * age + (p.sex === 'male' ? 5 : -161);
  const tdee = roundTo(bmr * p.activity, 100);
  const kcal = kcalForRate(tdee, p.rate);
  const protein = roundTo(2.2 * p.goalKg, 5);
  const fat = roundTo(0.8 * p.weightKg, 5);
  return { bmr: Math.round(bmr), tdee, targets: { kcal, protein, carb: carbFor(kcal, protein, fat), fat } };
}

export interface TrendRow {
  date: string;
  kg: number | null;
  trend: number;
}

/** Cân nặng xu hướng: trung bình trượt mũ α = 0,1, mỗi ngày một dòng; ngày không cân giữ nguyên. */
export function trendSeries(weights: Weight[]): TrendRow[] {
  if (weights.length === 0) return [];
  const byDate = new Map(weights.map((w) => [w.date, w.kg]));
  const dates = [...byDate.keys()].sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const rows: TrendRow[] = [];
  let trend = byDate.get(first)!;
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const kg = byDate.get(d) ?? null;
    if (kg !== null) trend = trend + 0.1 * (kg - trend);
    rows.push({ date: d, kg, trend });
  }
  return rows;
}

/** Xu hướng tại ngày gần nhất ≤ date; null nếu date trước lần cân đầu tiên. */
export function trendAt(rows: TrendRow[], date: string): number | null {
  let lo = 0;
  let hi = rows.length - 1;
  let found: number | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].date <= date) {
      found = rows[mid].trend;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export type AdaptiveResult =
  | {
      ok: true;
      tdee: number;
      observed: number;
      avgKcal: number;
      avgProtein: number;
      daysComplete: number;
      /** Số ngày được tính trong cửa sổ (không kể ngày Tết/nghỉ) */
      windowDays: number;
      trendStart: number;
      trendEnd: number;
      proposedKcal: number;
    }
  | { ok: false; reason: 'too_few_days' | 'too_few_complete' | 'too_few_weighins' };

export interface AdaptiveInput {
  days: Day[];
  entries: Entry[];
  trend: TrendRow[];
  startDate: string;
  today: string;
  oldTdee: number;
  deficit: number;
}

/**
 * TDEE thích ứng. Cửa sổ: tối đa 21 ngày gần nhất, kết thúc hôm qua, bỏ 7 ngày đầu kế hoạch
 * và các ngày chế độ Tết/nghỉ. Cần ≥ 14 ngày, ≥ 85 % ngày log đủ, ≥ 10 lần cân.
 */
export function adaptiveTdee(input: AdaptiveInput): AdaptiveResult {
  const end = addDays(input.today, -1);
  const skipUntil = addDays(input.startDate, 7);
  const earliest = addDays(input.today, -21);
  const start = skipUntil > earliest ? skipUntil : earliest;
  const dayMap = new Map(input.days.map((d) => [d.date, d]));
  const dates: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) dates.push(d);
  const eligible = dates.filter((d) => dayMap.get(d)?.mode !== 'break');
  if (eligible.length < 14) return { ok: false, reason: 'too_few_days' };
  const complete = eligible.filter((d) => dayMap.get(d)?.complete);
  if (complete.length < 0.85 * eligible.length) return { ok: false, reason: 'too_few_complete' };
  const weighed = new Set(input.trend.filter((r) => r.kg !== null).map((r) => r.date));
  if (eligible.filter((d) => weighed.has(d)).length < 10) return { ok: false, reason: 'too_few_weighins' };

  const totals = new Map<string, { kcal: number; protein: number }>();
  for (const e of input.entries) {
    const t = totals.get(e.date) ?? { kcal: 0, protein: 0 };
    t.kcal += e.macros.kcal;
    t.protein += e.macros.protein;
    totals.set(e.date, t);
  }
  const avgKcal = complete.reduce((s, d) => s + (totals.get(d)?.kcal ?? 0), 0) / complete.length;
  const avgProtein = complete.reduce((s, d) => s + (totals.get(d)?.protein ?? 0), 0) / complete.length;

  // Mốc đầu là ngày ngay trước cửa sổ, nên số khoảng ngày bằng số ngày trong cửa sổ
  const baseline = addDays(start, -1);
  const trendStart = trendAt(input.trend, baseline) ?? trendAt(input.trend, start);
  const trendEnd = trendAt(input.trend, end);
  if (trendStart === null || trendEnd === null) return { ok: false, reason: 'too_few_weighins' };
  const span = trendAt(input.trend, baseline) === null ? daysBetween(start, end) : daysBetween(baseline, end);
  const observed = avgKcal - ((trendEnd - trendStart) * KCAL_PER_KG) / Math.max(1, span);
  const tdee = Math.round(Math.min(input.oldTdee + 150, Math.max(input.oldTdee - 150, observed)));
  const proposedKcal = Math.max(MIN_KCAL, roundTo(tdee - input.deficit, 50));
  return {
    ok: true,
    tdee,
    observed: Math.round(observed),
    avgKcal: Math.round(avgKcal),
    avgProtein: Math.round(avgProtein),
    daysComplete: complete.length,
    windowDays: eligible.length,
    trendStart,
    trendEnd,
    proposedKcal,
  };
}

/** kg/tuần, âm là đang giảm; null nếu chưa có dữ liệu 14 ngày trước. */
export function weeklyRate(rows: TrendRow[], today: string): number | null {
  const now = trendAt(rows, today);
  const before = trendAt(rows, addDays(today, -14));
  if (now === null || before === null) return null;
  return (now - before) / 2;
}

/** Ngày dự kiến chạm cân mục tiêu theo tốc độ hiện tại; null nếu không giảm. */
export function forecastDate(trendNow: number, goalKg: number, rateKgPerWeek: number | null, today: string): string | null {
  if (trendNow <= goalKg) return today;
  if (rateKgPerWeek === null || rateKgPerWeek > -0.01) return null;
  const weeks = (trendNow - goalKg) / -rateKgPerWeek;
  return addDays(today, Math.ceil(weeks * 7));
}

/** % mỡ ước tính theo công thức US Navy cho nam (đơn vị cm). */
export function navyBodyFat(waistCm: number, neckCm: number, heightCm: number): number {
  return 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
}

/** Mục tiêu của một ngày: ngày Tết / nghỉ diet ăn mức duy trì (TDEE), phần calo thêm dồn vào carb. */
export function targetsFor(p: { targets: Macros; tdee: number }, mode: DayMode): Macros {
  if (mode !== 'break') return p.targets;
  return { ...p.targets, kcal: p.tdee, carb: carbFor(p.tdee, p.targets.protein, p.targets.fat) };
}
