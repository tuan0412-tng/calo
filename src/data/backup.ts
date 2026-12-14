/** File sao lưu JSON: tên file, kiểm tra trước khi nhập (để file lạ không xoá mất dữ liệu), tóm tắt nội dung. */
import type { Backup } from './types';

export class BackupError extends Error {}

export const backupFileName = (today: string) => `calo-backup-${today}.json`;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown) => typeof x === 'string';
const isDate = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const isMacros = (x: unknown) => isObj(x) && isNum(x.kcal) && isNum(x.protein) && isNum(x.carb) && isNum(x.fat);
const listOf = (x: unknown, ok: (item: Obj) => boolean) => Array.isArray(x) && x.every((i) => isObj(i) && ok(i));

/** Đọc nội dung file sao lưu; ném BackupError với lời nhắn dễ hiểu nếu không đúng định dạng. */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('File không đọc được: đây không phải file JSON');
  }
  const ok =
    isObj(raw) &&
    raw.version === 1 &&
    (raw.profile === null ||
      (isObj(raw.profile) && isMacros(raw.profile.targets) && isNum(raw.profile.tdee) && isDate(raw.profile.startDate))) &&
    listOf(raw.foods, (f) => isStr(f.id) && isStr(f.name) && listOf(f.units, (u) => isStr(u.label) && isMacros(u.macros))) &&
    listOf(
      raw.entries,
      (e) => isStr(e.id) && isDate(e.date) && ['lunch', 'dinner', 'extra'].includes(e.meal as string) && isStr(e.name) && isMacros(e.macros),
    ) &&
    listOf(raw.weights, (w) => isDate(w.date) && isNum(w.kg)) &&
    listOf(raw.measurements, (m) => isDate(m.date)) &&
    listOf(raw.days, (d) => isDate(d.date)) &&
    listOf(raw.checkins, (c) => isDate(c.weekStart));
  if (!ok) throw new BackupError('File này không phải bản sao lưu của Calo');
  return raw as unknown as Backup;
}

export function backupSummary(b: Backup): string {
  return `${b.foods.length} món trong kho · ${b.entries.length} lần ghi món · ${b.weights.length} lần cân`;
}
