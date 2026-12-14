import { backupFileName, backupSummary, parseBackup } from '../src/data/backup';
import { MemoryStore } from '../src/data/memoryStore';
import { fmtSince } from '../src/lib/format';
import { FIXED_NOW } from './helpers';

test('backup file is named after the local day', () => {
  expect(backupFileName('2026-12-24')).toBe('calo-backup-2026-12-24.json');
});

test('parseBackup reads an export back, and refuses anything else', async () => {
  const b = await MemoryStore.demo(FIXED_NOW).exportAll();
  expect(parseBackup(JSON.stringify(b, null, 2))).toEqual(b);
  expect(() => parseBackup('xin chào')).toThrow('File không đọc được');
  expect(() => parseBackup('{"version":2,"foods":[]}')).toThrow('File này không phải bản sao lưu của Calo');
  expect(() => parseBackup(JSON.stringify({ ...b, entries: [{ id: 1 }] }))).toThrow('File này không phải bản sao lưu của Calo');
  expect(() => parseBackup(JSON.stringify({ ...b, weights: [{ date: '2026-12-24', kg: '68' }] }))).toThrow(
    'File này không phải bản sao lưu của Calo',
  );
  expect(() => parseBackup(JSON.stringify({ ...b, profile: { sex: 'male' } }))).toThrow('File này không phải bản sao lưu của Calo');
});

test('backupSummary counts what the file holds', async () => {
  const b = await MemoryStore.demo(FIXED_NOW).exportAll();
  expect(backupSummary(b)).toBe(`${b.foods.length} món trong kho · ${b.entries.length} lần ghi món · ${b.weights.length} lần cân`);
});

test('fmtSince: how long ago the last sync was', () => {
  const now = Date.parse('2026-12-24T09:00:00Z');
  expect(fmtSince(now - 20_000, now)).toBe('vừa xong');
  expect(fmtSince(now - 2 * 60_000, now)).toBe('2 phút trước');
  expect(fmtSince(now - 3 * 3_600_000, now)).toBe('3 giờ trước');
  expect(fmtSince(now - 2 * 86_400_000, now)).toBe('2 ngày trước');
});
