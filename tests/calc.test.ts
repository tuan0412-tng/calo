import {
  adaptiveTdee, carbFor, computeTargets, DEFICIT, kcalForRate, forecastDate, MIN_KCAL, navyBodyFat, trendAt, trendSeries, weeklyRate, targetsFor,
  type TrendRow,
} from '../src/lib/calc';
import { addDays } from '../src/lib/format';
import type { Day, Entry } from '../src/data/types';

const me = { sex: 'male' as const, birthYear: 2004, heightCm: 164, weightKg: 68, goalKg: 60, activity: 1.465 as const, rate: 'medium' as const };

describe('computeTargets', () => {
  test('matches the numbers worked out in the spec', () => {
    const r = computeTargets(me, new Date('2026-12-14'));
    expect(r.bmr).toBe(1600);
    expect(r.tdee).toBe(2300);
    expect(r.targets).toEqual({ kcal: 1800, protein: 130, fat: 55, carb: 195 });
  });
  test('never goes below the 1.500 kcal floor', () => {
    const r = computeTargets({ ...me, activity: 1.2, rate: 'fast' }, new Date('2026-12-14'));
    expect(r.targets.kcal).toBe(MIN_KCAL);
    expect(MIN_KCAL).toBe(1500);
  });
  test('deficits per rate', () => {
    expect(DEFICIT).toEqual({ slow: 300, medium: 500, fast: 750 });
  });
  test('kcalForRate: a new pace on a known TDEE, rounded to 50, never under 1.500', () => {
    expect(kcalForRate(2180, 'slow')).toBe(1900);
    expect(kcalForRate(2300, 'medium')).toBe(1800);
    expect(kcalForRate(1900, 'fast')).toBe(1500);
  });
});

test('carbFor fills the rest of the calories, rounded to 5', () => {
  expect(carbFor(1700, 130, 55)).toBe(170);
  expect(carbFor(1800, 130, 55)).toBe(195);
  expect(carbFor(900, 200, 80)).toBe(0);
});

test('trendSeries holds the trend on days without a weigh-in', () => {
  const rows = trendSeries([
    { date: '2026-12-17', kg: 67.9 },
    { date: '2026-12-14', kg: 68 },
    { date: '2026-12-15', kg: 67.4 },
  ]);
  expect(rows.map((r) => r.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
  expect(rows.map((r) => r.kg)).toEqual([68, 67.4, null, 67.9]);
  const expected = [68, 67.94, 67.94, 67.936];
  rows.forEach((r, i) => expect(r.trend).toBeCloseTo(expected[i], 6));
  expect(trendSeries([])).toEqual([]);
});

test('trendAt returns the latest trend on or before a date', () => {
  const rows = trendSeries([{ date: '2026-12-14', kg: 68 }, { date: '2026-12-15', kg: 67.4 }]);
  expect(trendAt(rows, '2026-12-13')).toBeNull();
  expect(trendAt(rows, '2026-12-15')).toBeCloseTo(67.94, 6);
  expect(trendAt(rows, '2026-12-30')).toBeCloseTo(67.94, 6);
});

// ---- adaptive TDEE fixture: plan started 2026-12-14, check-in on 2027-01-04
const START = '2026-12-14';
const TODAY = '2027-01-04';
function linearTrend(from: string, fromKg: number, to: string, toKg: number, weighEvery = 1): TrendRow[] {
  const rows: TrendRow[] = [];
  const n = (Date.parse(to) - Date.parse(from)) / 86400000;
  for (let i = 0; i <= n; i++) {
    const trend = fromKg + ((toKg - fromKg) * i) / n;
    rows.push({ date: addDays(from, i), kg: i % weighEvery === 0 ? trend : null, trend });
  }
  return rows;
}
function fixture(opts: { windowFrom?: string; completeDays?: number; weighEvery?: number; breakDays?: number } = {}) {
  const from = opts.windowFrom ?? '2026-12-21';
  const days: Day[] = [];
  const entries: Entry[] = [];
  const n = (Date.parse('2027-01-03') - Date.parse(from)) / 86400000 + 1;
  for (let i = 0; i < n; i++) {
    const date = addDays(from, i);
    const complete = i < (opts.completeDays ?? n);
    const mode = i < (opts.breakDays ?? 0) ? 'break' : 'normal';
    days.push({ date, trained: false, complete, mode });
    entries.push({
      id: `e${i}`, date, meal: 'lunch', foodId: null, name: 'x', unitLabel: '', qty: 1, addOns: [],
      macros: { kcal: i % 2 ? 1800 : 1900, protein: i % 2 ? 110 : 114, carb: 0, fat: 0 }, createdAt: '',
    });
  }
  // Trend baseline is the day before the window: 67,2 on 2026-12-20 → 66,6 on 2027-01-03
  const trend = [
    ...linearTrend(START, 68, '2026-12-19', 67.25),
    ...linearTrend('2026-12-20', 67.2, '2027-01-03', 66.6, opts.weighEvery ?? 1),
  ];
  return { days, entries, trend, startDate: START, today: TODAY, oldTdee: 2300, deficit: 500 };
}

describe('adaptiveTdee', () => {
  test('derives real TDEE and a new target from intake and trend', () => {
    const r = adaptiveTdee(fixture());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.avgKcal).toBe(1850);
    expect(r.avgProtein).toBe(112);
    expect(r.daysComplete).toBe(14);
    expect(r.windowDays).toBe(14);
    expect(r.trendStart).toBeCloseTo(67.2, 6);
    expect(r.trendEnd).toBeCloseTo(66.6, 6);
    expect(Math.abs(r.observed - 2180)).toBeLessThanOrEqual(5);
    expect(Math.abs(r.tdee - 2180)).toBeLessThanOrEqual(5);
    expect(r.proposedKcal).toBe(1700);
  });
  test('moves TDEE at most 150 kcal per check-in', () => {
    const r = adaptiveTdee({ ...fixture(), oldTdee: 2400 });
    expect(r.ok && r.tdee).toBe(2250);
    expect(r.ok && r.proposedKcal).toBe(1750);
  });
  test('insufficient: fewer than 14 usable days', () => {
    expect(adaptiveTdee({ ...fixture(), today: '2026-12-31' })).toEqual({ ok: false, reason: 'too_few_days' });
  });
  test('insufficient: under 85 % of days logged completely', () => {
    expect(adaptiveTdee(fixture({ completeDays: 11 }))).toEqual({ ok: false, reason: 'too_few_complete' });
    expect(adaptiveTdee(fixture({ completeDays: 12 })).ok).toBe(true);
  });
  test('insufficient: fewer than 10 weigh-ins', () => {
    expect(adaptiveTdee(fixture({ weighEvery: 2 }))).toEqual({ ok: false, reason: 'too_few_weighins' });
  });
  test('insufficient: Tết / diet-break days do not count', () => {
    expect(adaptiveTdee(fixture({ breakDays: 2 }))).toEqual({ ok: false, reason: 'too_few_days' });
  });
  test('the first 7 days of the plan are skipped', () => {
    // only 7 days since the start: window would be entirely inside the skipped week
    expect(adaptiveTdee({ ...fixture(), today: '2026-12-21' })).toEqual({ ok: false, reason: 'too_few_days' });
  });
});

test('weeklyRate compares today with 14 days ago', () => {
  const rows = linearTrend('2026-12-21', 67.2, '2027-01-04', 66.6);
  expect(weeklyRate(rows, '2027-01-04')).toBeCloseTo(-0.3, 6);
  expect(weeklyRate(rows, '2026-12-30')).toBeNull();
});

test('forecastDate', () => {
  expect(forecastDate(66.6, 60, 0.1, '2027-01-04')).toBeNull();
  expect(forecastDate(66.6, 60, null, '2027-01-04')).toBeNull();
  expect(forecastDate(66.6, 60, -0.45, '2027-01-04')).toBe('2027-04-17');
  expect(forecastDate(59.8, 60, -0.45, '2027-01-04')).toBe('2027-01-04');
});

test('navyBodyFat (male, cm)', () => {
  expect(navyBodyFat(89, 37, 164)).toBeCloseTo(22.6, 1);
});

test('targetsFor: break days eat at maintenance and carbs take up the difference', () => {
  const p = { targets: { kcal: 1800, protein: 130, carb: 195, fat: 55 }, tdee: 2300 };
  expect(targetsFor(p, 'normal')).toEqual(p.targets);
  expect(targetsFor(p, 'drinking')).toEqual(p.targets);
  expect(targetsFor(p, 'break')).toEqual({ kcal: 2300, protein: 130, carb: 320, fat: 55 });
});
