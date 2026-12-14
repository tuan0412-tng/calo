import type { Activity, Rate, Trust } from '../data/types';
import { DEFICIT, KCAL_PER_KG } from '../lib/calc';
import { fmtDec } from '../lib/format';

/** Nguồn của con số: Đã cân (xanh lá) · Tham khảo (vàng) · Tự tạo (xanh dương) */
export const TRUST_LABEL: Record<Trust, string> = { weighed: 'Đã cân', reference: 'Tham khảo', custom: 'Tự tạo' };

/** Mức vận động (hệ số theo spec §6) */
export const ACTIVITY_OPTIONS: { value: Activity; label: string; short: string; hint: string }[] = [
  { value: 1.2, label: 'Ít vận động', short: 'Ít vận động', hint: 'ngồi cả ngày, không tập' },
  { value: 1.375, label: 'Tập 1–3 buổi/tuần', short: 'Tập 1–3 buổi', hint: 'đi lại ít' },
  { value: 1.465, label: 'Tập 3–5 buổi/tuần', short: 'Tập 3–5 buổi', hint: 'công việc ngồi nhiều' },
  { value: 1.55, label: 'Tập nặng / đi lại nhiều', short: 'Tập nặng', hint: 'hoặc công việc phải đi lại nhiều' },
  { value: 1.725, label: 'Rất nhiều', short: 'Rất nhiều', hint: 'lao động chân tay, tập 2 buổi mỗi ngày' },
];

export const RATE_LABEL: Record<Rate, string> = { slow: 'Chậm', medium: 'Vừa', fast: 'Nhanh' };
export const RATES: Rate[] = ['slow', 'medium', 'fast'];
/** kg/tuần ứng với mức thâm hụt: 300 → 0,27 · 500 → 0,45 · 750 → 0,68 */
export const rateKgPerWeek = (r: Rate) => (DEFICIT[r] * 7) / KCAL_PER_KG;
export const rateText = (r: Rate) => `${fmtDec(rateKgPerWeek(r), 2)} kg/tuần`;
