import { trendSeries, type AdaptiveInput, type TrendRow } from '../src/lib/calc';
import { addDays } from '../src/lib/format';
import {
  checkinDayFor, checkinDaysNeeded, forecastWithTet, planWeek, progressWarnings, weekRows,
} from '../src/lib/progress';
import type { Day, Entry } from '../src/data/types';
import { checkinData, START } from './checkinFixture';

function linearTrend(from: string, fromKg: number, to: string, toKg: number): TrendRow[] {
  const n = (Date.parse(to) - Date.parse(from)) / 86400000;
  return Array.from({ length: n + 1 }, (_, i) => {
    const trend = fromKg + ((toKg - fromKg) * i) / n;
    return { date: addDays(from, i), kg: trend, trend };
  });
}

const entry = (date: string, protein: number): Entry => ({
  id: date, date, meal: 'lunch', foodId: null, name: 'x', unitLabel: '', qty: 1, addOns: [],
  macros: { kcal: 1800, protein, carb: 0, fat: 0 }, createdAt: `${date}T05:00:00.000Z`,
});

function adaptiveInput(today: string, completeDays = 14): AdaptiveInput {
  const data = checkinData();
  const days: Day[] = data.days.map((d, i) => ({ ...d, complete: i < completeDays }));
  return { days, entries: data.entries, trend: trendSeries(data.weights), startDate: START, today, oldTdee: 2300, deficit: 500 };
}

test('planWeek counts plan weeks from the start date; checkinDayFor finds the last check-in day', () => {
  expect(planWeek(START, '2026-12-14')).toBe(1);
  expect(planWeek(START, '2026-12-20')).toBe(1);
  expect(planWeek(START, '2026-12-21')).toBe(2);
  expect(planWeek(START, '2027-01-04')).toBe(4);
  expect(checkinDayFor('2027-01-04', 1)).toBe('2027-01-04');
  expect(checkinDayFor('2026-12-31', 1)).toBe('2026-12-28');
  expect(checkinDayFor('2026-12-31', 0)).toBe('2026-12-27');
});

test('checkinDaysNeeded: how many more complete days before a check-in can run', () => {
  expect(checkinDaysNeeded(adaptiveInput('2027-01-04'))).toBe(0);
  expect(checkinDaysNeeded(adaptiveInput('2026-12-31'))).toBe(4);
  expect(checkinDaysNeeded(adaptiveInput('2027-01-04', 11))).toBe(6);
  // kế hoạch vừa bắt đầu: bỏ tuần đầu + 14 ngày
  expect(checkinDaysNeeded({ ...adaptiveInput(START), days: [], entries: [], trend: [] })).toBe(21);
});

test('weekRows: one row per plan week, newest first', () => {
  const data = checkinData();
  const rows = weekRows({
    startDate: START, today: '2027-01-04', days: data.days, entries: data.entries, trend: trendSeries(data.weights),
    checkins: [{ weekStart: '2027-01-04', avgKcal: 1850, avgProtein: 112, daysComplete: 14, trendStart: 67.2, trendEnd: 66.6, tdee: 2180, proposedKcal: 1700, status: 'accepted' }],
  });
  expect(rows.map((r) => r.week)).toEqual([3, 2, 1]);
  const [w3, , w1] = rows;
  expect([w3.from, w3.to, w3.complete, w3.length]).toEqual(['2026-12-28', '2027-01-03', 7, 7]);
  expect(w3.avgKcal).toBe(1843);
  expect(w3.avgProtein).toBe(112);
  expect(w3.trendFrom).toBeCloseTo(67.2 - (0.6 * 8) / 14, 6); // 28/12 là ngày thứ 8 sau 20/12
  expect(w3.trendTo).toBeCloseTo(66.6, 6);
  expect(w3.tdee).toBe(2180);
  expect([w1.from, w1.to, w1.complete, w1.avgKcal, w1.tdee]).toEqual(['2026-12-14', '2026-12-20', 0, null, null]);
  expect(w1.trendFrom).toBeCloseTo(68, 6);
  expect(w1.trendTo).toBeCloseTo(67.2, 6);
});

test('warning: losing faster than 1 % a week, two weeks running', () => {
  const fast = linearTrend('2026-12-10', 70, '2026-12-24', 68.4);
  expect(progressWarnings({ today: '2026-12-24', trend: fast, entries: [], days: [] })).toEqual(['fast_loss']);
  const steady = linearTrend('2026-12-10', 70, '2026-12-24', 69);
  expect(progressWarnings({ today: '2026-12-24', trend: steady, entries: [], days: [] })).toEqual([]);
});

test('warning: protein under 100 g three days running', () => {
  const low = ['2026-12-21', '2026-12-22', '2026-12-23'].map((d) => entry(d, 90));
  expect(progressWarnings({ today: '2026-12-24', trend: [], entries: low, days: [] })).toEqual(['low_protein']);
  const oneOk = [...low.slice(0, 2), entry('2026-12-23', 105)];
  expect(progressWarnings({ today: '2026-12-24', trend: [], entries: oneOk, days: [] })).toEqual([]);
});

test('warning: trend flat for 3 weeks although days were logged completely', () => {
  const flat = linearTrend('2026-12-03', 66.6, '2026-12-24', 66.6);
  const days = (share: number): Day[] =>
    Array.from({ length: 21 }, (_, i) => ({ date: addDays('2026-12-03', i), trained: false, complete: i < 21 * share, mode: 'normal' }));
  expect(progressWarnings({ today: '2026-12-24', trend: flat, entries: [], days: days(1) })).toEqual(['plateau']);
  expect(progressWarnings({ today: '2026-12-24', trend: flat, entries: [], days: days(0.5) })).toEqual([]);
});

test('forecast adds a week when Tết falls before the goal date', () => {
  expect(forecastWithTet(66.6, 60, -0.45, '2027-01-04')).toEqual({ date: '2027-04-24', tet: true });
  expect(forecastWithTet(66.6, 60, -0.45, '2027-03-01')).toEqual({ date: '2027-06-12', tet: false });
  expect(forecastWithTet(66.6, 60, 0.1, '2027-01-04')).toEqual({ date: null, tet: false });
  expect(forecastWithTet(59.8, 60, -0.3, '2027-01-04')).toEqual({ date: '2027-01-04', tet: false });
});

test('weekRows: the running week counts finished days, and today only once it is marked complete', () => {
  const data = checkinData();
  const extra = (date: string): Entry => ({ ...entry(date, 120), id: `x-${date}` });
  const base = { startDate: START, trend: trendSeries(data.weights), checkins: [] };
  // Thứ Hai 04/01 mới ghi bữa trưa: tuần 4 chưa có hàng
  expect(weekRows({ ...base, today: '2027-01-04', days: data.days, entries: [...data.entries, extra('2027-01-04')] })[0].week).toBe(3);
  // Thứ Ba: Thứ Hai đã log đủ, hôm nay đang ghi dở
  const days: Day[] = [...data.days, { date: '2027-01-04', trained: false, complete: true, mode: 'normal' }];
  const entries = [...data.entries, extra('2027-01-04'), extra('2027-01-05')];
  const [w4] = weekRows({ ...base, today: '2027-01-05', days, entries });
  expect([w4.week, w4.complete, w4.length, w4.avgKcal]).toEqual([4, 1, 1, 1800]);
  // Tối Thứ Ba bấm "log đủ"
  const doneToday: Day[] = [...days, { date: '2027-01-05', trained: false, complete: true, mode: 'normal' }];
  const [w4b] = weekRows({ ...base, today: '2027-01-05', days: doneToday, entries });
  expect([w4b.complete, w4b.length]).toEqual([2, 2]);
});
