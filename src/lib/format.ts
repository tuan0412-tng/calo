/** Định dạng số & ngày kiểu Việt Nam. Ngày trong app là chuỗi khoá 'YYYY-MM-DD'. */
import type { Meal } from '../data/types';

const intFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const decFmts = new Map<number, Intl.NumberFormat>();

export function fmtInt(n: number): string {
  return intFmt.format(Math.round(n));
}

export function fmtDec(n: number, digits = 1): string {
  let f = decFmts.get(digits);
  if (!f) {
    f = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    decFmts.set(digits, f);
  }
  return f.format(n).replace('−', '-');
}

/** Đọc số người dùng gõ: "67,4", "67.4", "1.800", "1.800,5". Trả null nếu không phải số. */
export function parseViNumber(s: string): number | null {
  const t = s.replace(/\s/g, '');
  if (!t) return null;
  let norm = t;
  if (t.includes(',')) {
    if (t.split(',').length > 2) return null;
    norm = t.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    norm = t.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(norm)) return null;
  return Number(norm);
}

const keyFmts = new Map<string, Intl.DateTimeFormat>();

/** Ngày theo giờ địa phương (mặc định giờ Việt Nam) dạng 'YYYY-MM-DD'. */
export function localDateKey(d: Date, tz = 'Asia/Ho_Chi_Minh'): string {
  let f = keyFmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    keyFmts.set(tz, f);
  }
  return f.format(d);
}

const DAY_MS = 86_400_000;
const toUtc = (key: string) => Date.parse(`${key}T00:00:00Z`);

export function addDays(key: string, n: number): string {
  return new Date(toUtc(key) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Số ngày từ a tới b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

/** 0 = Chủ Nhật … 6 = Thứ Bảy */
export function weekdayOf(key: string): number {
  return new Date(toUtc(key)).getUTCDay();
}

export const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function fmtShortDate(key: string): string {
  return `${key.slice(8, 10)}/${key.slice(5, 7)}`;
}

/** "Thứ Năm, 24/12" */
export function fmtDayLabel(key: string): string {
  return `${WEEKDAYS[weekdayOf(key)]}, ${fmtShortDate(key)}`;
}

/** "đầu / giữa / cuối tháng 4/2027" */
export function fmtMonthPart(key: string): string {
  const day = Number(key.slice(8, 10));
  const part = day <= 10 ? 'đầu' : day <= 20 ? 'giữa' : 'cuối';
  return `${part} tháng ${Number(key.slice(5, 7))}/${key.slice(0, 4)}`;
}

const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "12:40" theo giờ Việt Nam */
export function fmtTime(iso: string): string {
  return timeFmt.format(new Date(iso));
}

/** Bữa mặc định theo giờ Việt Nam: trước 10h là bữa phụ (sáng), 10–15h trưa, 15–23h tối, khuya là bữa phụ. */
export function defaultMeal(d: Date): Meal {
  const h = Number(timeFmt.format(d).slice(0, 2));
  if (h < 10) return 'extra';
  if (h < 15) return 'lunch';
  if (h < 23) return 'dinner';
  return 'extra';
}

/** "Ăn gần nhất": Hôm nay · Hôm qua · 3 ngày trước · Tuần trước · 2 tuần trước · 2 tháng trước. */
export function fmtAgo(date: string | null, today: string): string {
  if (!date) return 'Chưa ăn';
  const n = daysBetween(date, today);
  if (n <= 0) return 'Hôm nay';
  if (n === 1) return 'Hôm qua';
  if (n < 7) return `${n} ngày trước`;
  if (n < 14) return 'Tuần trước';
  if (n < 60) return `${Math.floor(n / 7)} tuần trước`;
  return `${Math.floor(n / 30)} tháng trước`;
}

/** Đã bao lâu kể từ một mốc (mili giây): "vừa xong" · "2 phút trước" · "3 giờ trước" · "2 ngày trước". */
export function fmtSince(thenMs: number, nowMs: number): string {
  const s = Math.max(0, (nowMs - thenMs) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
}
