import {
  addDays, daysBetween, fmtDayLabel, fmtDec, fmtInt, fmtMonthPart, fmtShortDate, localDateKey, parseViNumber, weekdayOf, fmtTime, defaultMeal, fmtAgo,
} from '../src/lib/format';

describe('parseViNumber', () => {
  test.each([
    ['67,4', 67.4],
    ['67.4', 67.4],
    ['1.800', 1800],
    [' 160 ', 160],
    ['0,5', 0.5],
    ['1.800,5', 1800.5],
  ])('%s → %s', (input, expected) => {
    expect(parseViNumber(input)).toBe(expected);
  });
  test.each(['abc', '', '   ', '6,7,8'])('%s → null', (input) => {
    expect(parseViNumber(input)).toBeNull();
  });
});

test('fmtInt uses dot thousands', () => {
  expect(fmtInt(1800)).toBe('1.800');
  expect(fmtInt(780.4)).toBe('780');
});

test('fmtDec uses decimal comma', () => {
  expect(fmtDec(67.4)).toBe('67,4');
  expect(fmtDec(-0.3)).toBe('-0,3');
  expect(fmtDec(66, 1)).toBe('66,0');
});

test('localDateKey uses Vietnam time', () => {
  expect(localDateKey(new Date('2026-12-24T16:30:00Z'))).toBe('2026-12-24');
  expect(localDateKey(new Date('2026-12-24T17:30:00Z'))).toBe('2026-12-25');
});

test('date key arithmetic', () => {
  expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  expect(addDays('2027-01-04', -21)).toBe('2026-12-14');
  expect(daysBetween('2026-12-14', '2027-01-04')).toBe(21);
  expect(weekdayOf('2026-12-14')).toBe(1); // Thứ Hai
  expect(weekdayOf('2026-12-24')).toBe(4); // Thứ Năm
});

test('vietnamese date labels', () => {
  expect(fmtDayLabel('2026-12-24')).toBe('Thứ Năm, 24/12');
  expect(fmtDayLabel('2026-12-27')).toBe('Chủ Nhật, 27/12');
  expect(fmtShortDate('2027-01-04')).toBe('04/01');
  expect(fmtMonthPart('2027-04-17')).toBe('giữa tháng 4/2027');
  expect(fmtMonthPart('2027-05-03')).toBe('đầu tháng 5/2027');
  expect(fmtMonthPart('2027-04-28')).toBe('cuối tháng 4/2027');
});

test('fmtTime shows the time in Vietnam', () => {
  expect(fmtTime('2026-12-24T05:40:00.000Z')).toBe('12:40');
  expect(fmtTime('2026-12-24T17:05:00.000Z')).toBe('00:05');
});

test('defaultMeal follows the clock in Vietnam', () => {
  expect(defaultMeal(new Date('2026-12-24T01:00:00Z'))).toBe('extra'); // 08:00
  expect(defaultMeal(new Date('2026-12-24T03:00:00Z'))).toBe('lunch'); // 10:00
  expect(defaultMeal(new Date('2026-12-24T07:59:00Z'))).toBe('lunch'); // 14:59
  expect(defaultMeal(new Date('2026-12-24T09:00:00Z'))).toBe('dinner'); // 16:00
  expect(defaultMeal(new Date('2026-12-24T16:30:00Z'))).toBe('extra'); // 23:30
});

test('fmtAgo: how long ago, in words', () => {
  const today = '2026-12-24';
  expect(fmtAgo(null, today)).toBe('Chưa ăn');
  expect(fmtAgo('2026-12-24', today)).toBe('Hôm nay');
  expect(fmtAgo('2026-12-23', today)).toBe('Hôm qua');
  expect(fmtAgo('2026-12-21', today)).toBe('3 ngày trước');
  expect(fmtAgo('2026-12-17', today)).toBe('Tuần trước');
  expect(fmtAgo('2026-12-11', today)).toBe('Tuần trước');
  expect(fmtAgo('2026-12-10', today)).toBe('2 tuần trước');
  expect(fmtAgo('2026-10-26', today)).toBe('8 tuần trước');
  expect(fmtAgo('2026-10-25', today)).toBe('2 tháng trước');
});
