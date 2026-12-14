/** Đọc form hồ sơ (chuỗi người dùng gõ) thành số để tính mục tiêu. Dùng chung cho Thiết lập lần đầu và Cài đặt. */
import type { Activity, Profile, Rate, Sex } from '../data/types';
import type { TargetInput } from './calc';
import { fmtDec, parseViNumber } from './format';

export interface ProfileForm {
  sex: Sex;
  birthYear: string;
  heightCm: string;
  weightKg: string;
  goalKg: string;
  goalWaistCm: string;
  activity: Activity;
  rate: Rate;
}

export type ProfileValues = TargetInput & { goalWaistCm: number | null };

const round1 = (n: number) => Math.round(n * 10) / 10;
const plain = (n: number) => fmtDec(n, Number.isInteger(n) ? 0 : 1);

export function profileFormOf(p: Profile, weightKg: number | null): ProfileForm {
  return {
    sex: p.sex,
    birthYear: String(p.birthYear),
    heightCm: plain(p.heightCm),
    weightKg: weightKg === null ? '' : fmtDec(weightKg),
    goalKg: plain(p.goalKg),
    goalWaistCm: p.goalWaistCm == null ? '' : plain(p.goalWaistCm),
    activity: p.activity,
    rate: p.rate,
  };
}

/** Kiểm từng ô theo thứ tự trên màn hình; lỗi đầu tiên được báo kèm ví dụ. */
export function readProfileForm(
  f: ProfileForm,
  opts: { thisYear: number; requireLoss?: boolean },
): { ok: true; value: ProfileValues } | { ok: false; error: string } {
  const year = parseViNumber(f.birthYear);
  if (year === null || !Number.isInteger(year) || year < opts.thisYear - 90 || year > opts.thisYear - 14) {
    return { ok: false, error: 'Nhập năm sinh, vd 2004' };
  }
  const height = parseViNumber(f.heightCm);
  if (height === null || height < 120 || height > 230) return { ok: false, error: 'Nhập chiều cao, vd 164' };
  const weight = parseViNumber(f.weightKg);
  if (weight === null || weight < 30 || weight > 250) return { ok: false, error: 'Nhập cân hiện tại, vd 68' };
  const goal = parseViNumber(f.goalKg);
  if (goal === null || goal < 30 || goal > 250) return { ok: false, error: 'Nhập cân mục tiêu, vd 60' };
  if (opts.requireLoss && goal >= weight) return { ok: false, error: 'Cân mục tiêu cần thấp hơn cân hiện tại' };
  let waist: number | null = null;
  if (f.goalWaistCm.trim()) {
    waist = parseViNumber(f.goalWaistCm);
    if (waist === null || waist < 40 || waist > 200) return { ok: false, error: 'Vòng bụng mục tiêu chưa đúng, vd 82' };
  }
  return {
    ok: true,
    value: {
      sex: f.sex,
      birthYear: year,
      heightCm: round1(height),
      weightKg: round1(weight),
      goalKg: round1(goal),
      activity: f.activity,
      rate: f.rate,
      goalWaistCm: waist === null ? null : round1(waist),
    },
  };
}
