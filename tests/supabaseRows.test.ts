// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as rows from '../src/data/supabaseRows';
import type { Checkin, Day, Entry, Food, Measurement, Profile, Weight } from '../src/data/types';

const SQL = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
function columns(table: string): string[] {
  const body = SQL.match(new RegExp(`create table if not exists public\\.${table} \\(([\\s\\S]*?)\\n\\);`))![1];
  return body.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((c) => c && !['primary', 'unique', 'check'].includes(c));
}

const profile: Profile = {
  sex: 'male', birthYear: 2004, heightCm: 164, goalKg: 60, activity: 1.465, rate: 'medium',
  targets: { kcal: 1800, protein: 130, carb: 195, fat: 55 }, tdee: 2300, checkinWeekday: 1, reminders: ['13:00'],
  goalWaistCm: null, startDate: '2026-12-14',
};
const food: Food = {
  id: '6f0c0c9e-1111-4111-8111-111111111111', name: 'Phở', aliases: ['pho'], trust: 'weighed', isCombo: true, favorite: true,
  lastEatenAt: '2026-12-24T05:40:00.000Z', addOns: [{ label: '+ trứng', macros: { kcal: 75, protein: 6, carb: 1, fat: 5 } }],
  components: [{ foodId: null, name: 'Bánh phở', amount: '200 g', macros: { kcal: 220, protein: 4, carb: 50, fat: 0 } }],
  units: [{ id: 'u1', label: 'tô', grams: null, macros: { kcal: 420, protein: 26, carb: 55, fat: 10 }, mine: false }],
};
const entry: Entry = {
  id: '6f0c0c9e-2222-4222-8222-222222222222', date: '2026-12-24', meal: 'dinner', foodId: food.id, name: 'Phở', unitLabel: 'tô',
  qty: 1.5, addOns: ['+ trứng'], macros: { kcal: 705, protein: 45, carb: 84, fat: 20 }, createdAt: '2026-12-24T12:00:00.000Z',
};
const weight: Weight = { date: '2026-12-24', kg: 67.4 };
const measurement: Measurement = { date: '2026-12-24', waistCm: 89, neckCm: null };
const day: Day = { date: '2026-12-24', trained: true, complete: false, mode: 'drinking' };
const checkin: Checkin = {
  weekStart: '2027-01-04', avgKcal: 1850, avgProtein: 112, daysComplete: 14, trendStart: 67.2, trendEnd: 66.6, tdee: 2180,
  proposedKcal: 1700, status: 'kept',
};

test.each([
  ['profiles', profile, rows.profileToRow, rows.rowToProfile],
  ['foods', food, rows.foodToRow, rows.rowToFood],
  ['entries', entry, rows.entryToRow, rows.rowToEntry],
  ['weights', weight, rows.weightToRow, rows.rowToWeight],
  ['measurements', measurement, rows.measurementToRow, rows.rowToMeasurement],
  ['days', day, rows.dayToRow, rows.rowToDay],
  ['checkins', checkin, rows.checkinToRow, rows.rowToCheckin],
] as const)('%s: row mapping round-trips and only uses real columns', (table, value, toRow, fromRow) => {
  const row = (toRow as (v: unknown) => Record<string, unknown>)(value);
  const cols = columns(table);
  for (const key of Object.keys(row)) expect(cols).toContain(key);
  // PostgREST trả numeric dạng chuỗi ở một số cấu hình: mapper phải đọc được cả hai
  const asStrings = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v]));
  expect((fromRow as (r: unknown) => unknown)(row)).toEqual(value);
  expect((fromRow as (r: unknown) => unknown)(asStrings)).toEqual(value);
});

test('store errors are translated for the user', () => {
  expect(rows.toStoreError(new TypeError('Failed to fetch')).message).toMatch(/kết nối/);
  expect(rows.toStoreError({ message: 'Invalid login credentials' }).message).toBe('Sai email hoặc mật khẩu');
  expect(rows.toStoreError({ message: 'Email not confirmed' }).message).toMatch(/xác nhận/);
  expect(rows.toStoreError({ message: 'new row violates check constraint "profiles_target_kcal_check"' }).message).toMatch(/1\.500/);
});
