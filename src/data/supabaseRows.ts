/** Chuyển đổi giữa dòng trong Postgres (snake_case) và kiểu trong app (camelCase), và dịch lỗi. */
import { StoreError } from './store';
import type { Activity, Checkin, Day, Entry, Food, Measurement, Profile, Weight } from './types';

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const profileToRow = (p: Profile): Row => ({
  sex: p.sex,
  birth_year: p.birthYear,
  height_cm: p.heightCm,
  goal_kg: p.goalKg,
  activity: p.activity,
  rate: p.rate,
  target_kcal: p.targets.kcal,
  target_protein: p.targets.protein,
  target_carb: p.targets.carb,
  target_fat: p.targets.fat,
  tdee: p.tdee,
  checkin_weekday: p.checkinWeekday,
  reminders: p.reminders,
  goal_waist_cm: p.goalWaistCm,
  start_date: p.startDate,
});

export const rowToProfile = (r: Row): Profile => ({
  sex: r.sex as Profile['sex'],
  birthYear: num(r.birth_year),
  heightCm: num(r.height_cm),
  goalKg: num(r.goal_kg),
  activity: num(r.activity) as Activity,
  rate: r.rate as Profile['rate'],
  targets: { kcal: num(r.target_kcal), protein: num(r.target_protein), carb: num(r.target_carb), fat: num(r.target_fat) },
  tdee: num(r.tdee),
  checkinWeekday: num(r.checkin_weekday),
  reminders: (r.reminders as string[]) ?? [],
  goalWaistCm: numOrNull(r.goal_waist_cm),
  startDate: r.start_date as string,
});

export const foodToRow = (f: Food): Row => ({
  ...(f.id ? { id: f.id } : {}),
  name: f.name,
  aliases: f.aliases,
  units: f.units,
  add_ons: f.addOns,
  trust: f.trust,
  is_combo: f.isCombo,
  components: f.components,
  favorite: f.favorite,
  last_eaten_at: f.lastEatenAt,
});

/** Postgres trả timestamptz dạng "2026-12-24T05:40:00+00:00": đổi về dạng ISO của JavaScript. */
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export const rowToFood = (r: Row): Food => ({
  id: r.id as string,
  name: r.name as string,
  aliases: (r.aliases as string[]) ?? [],
  units: (r.units as Food['units']) ?? [],
  addOns: (r.add_ons as Food['addOns']) ?? [],
  trust: r.trust as Food['trust'],
  isCombo: !!r.is_combo,
  components: (r.components as Food['components']) ?? [],
  favorite: !!r.favorite,
  lastEatenAt: iso(r.last_eaten_at),
});

export const entryToRow = (e: Entry): Row => ({
  ...(e.id ? { id: e.id } : {}),
  date: e.date,
  meal: e.meal,
  food_id: e.foodId,
  name: e.name,
  unit_label: e.unitLabel,
  qty: e.qty,
  add_ons: e.addOns,
  kcal: e.macros.kcal,
  protein: e.macros.protein,
  carb: e.macros.carb,
  fat: e.macros.fat,
  ...(e.createdAt ? { created_at: e.createdAt } : {}),
});

export const rowToEntry = (r: Row): Entry => ({
  id: r.id as string,
  date: r.date as string,
  meal: r.meal as Entry['meal'],
  foodId: (r.food_id as string | null) ?? null,
  name: r.name as string,
  unitLabel: (r.unit_label as string) ?? '',
  qty: num(r.qty),
  addOns: (r.add_ons as string[]) ?? [],
  macros: { kcal: num(r.kcal), protein: num(r.protein), carb: num(r.carb), fat: num(r.fat) },
  createdAt: iso(r.created_at) ?? '',
});

export const weightToRow = (w: Weight): Row => ({ date: w.date, kg: w.kg });
export const rowToWeight = (r: Row): Weight => ({ date: r.date as string, kg: num(r.kg) });

export const measurementToRow = (m: Measurement): Row => ({ date: m.date, waist_cm: m.waistCm, neck_cm: m.neckCm });
export const rowToMeasurement = (r: Row): Measurement => ({
  date: r.date as string,
  waistCm: numOrNull(r.waist_cm),
  neckCm: numOrNull(r.neck_cm),
});

export const dayToRow = (d: Day): Row => ({ date: d.date, trained: d.trained, complete: d.complete, mode: d.mode });
export const rowToDay = (r: Row): Day => ({
  date: r.date as string,
  trained: !!r.trained,
  complete: !!r.complete,
  mode: r.mode as Day['mode'],
});

export const checkinToRow = (c: Checkin): Row => ({
  week_start: c.weekStart,
  avg_kcal: c.avgKcal,
  avg_protein: c.avgProtein,
  days_complete: c.daysComplete,
  trend_start: c.trendStart,
  trend_end: c.trendEnd,
  tdee: c.tdee,
  proposed_kcal: c.proposedKcal,
  status: c.status,
});
export const rowToCheckin = (r: Row): Checkin => ({
  weekStart: r.week_start as string,
  avgKcal: num(r.avg_kcal),
  avgProtein: num(r.avg_protein),
  daysComplete: num(r.days_complete),
  trendStart: num(r.trend_start),
  trendEnd: num(r.trend_end),
  tdee: num(r.tdee),
  proposedKcal: num(r.proposed_kcal),
  status: r.status as Checkin['status'],
});

/** Dịch lỗi của Supabase / mạng sang câu dễ hiểu. */
export function toStoreError(e: unknown): StoreError {
  if (e instanceof StoreError) return e;
  const msg = e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e);
  if (/failed to fetch|networkerror|network request failed|fetch failed|load failed/i.test(msg))
    return new StoreError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'offline');
  if (/invalid login credentials/i.test(msg)) return new StoreError('Sai email hoặc mật khẩu', 'auth');
  if (/email not confirmed/i.test(msg))
    return new StoreError('Email chưa được xác nhận. Trong Supabase, tạo user với "Auto Confirm User".', 'auth');
  if (/jwt|refresh token|not authenticated/i.test(msg)) return new StoreError('Phiên đăng nhập đã hết, hãy đăng nhập lại.', 'auth');
  if (/target_kcal/i.test(msg)) return new StoreError('Mục tiêu tối thiểu 1.500 kcal.');
  return new StoreError(`Máy chủ báo lỗi: ${msg}`);
}
