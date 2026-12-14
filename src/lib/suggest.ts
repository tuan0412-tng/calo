import type { AddOn, Food, Macros, Unit } from '../data/types';
import { entryMacros } from './portion';

export interface Suggestion {
  food: Food;
  unit: Unit;
  /** Món thêm giàu đạm đi kèm (vd "+ 2 trứng luộc"), có thể rỗng */
  addOns: AddOn[];
  macros: Macros;
}

/** Món cỡ một bữa: từ 250 kcal trở lên. */
const MEAL_MIN_KCAL = 250;
/** Món thêm chỉ được gợi ý khi góp từ 5 g protein trở lên (trứng, chả…), không gợi ý thêm bánh hay nước béo. */
const PROTEIN_ADDON_MIN = 5;

export interface SuggestOptions {
  n?: number;
  /** id các món đã ăn trong ngày: không gợi ý lại */
  exclude?: string[];
}

/**
 * Gợi ý bữa tối vừa ngân sách. Lấy từ món đã từng ăn và bữa quen nếu đủ n món, không thì từ cả kho.
 * Mỗi món có thể kèm một món thêm giàu đạm nếu vẫn vừa ngân sách và lấp được nhiều protein hơn.
 * Xếp theo phần protein lấp được khoảng thiếu (tối đa bằng khoảng thiếu), hoà thì món nhẹ calo hơn lên trước.
 */
export function suggestDinner(remaining: Macros, proteinGap: number, foods: Food[], opts: SuggestOptions = {}): Suggestion[] {
  const n = opts.n ?? 3;
  const skip = new Set(opts.exclude ?? []);
  const gap = Math.max(0, proteinGap);
  const covered = (m: Macros) => Math.min(m.protein, gap);
  const better = (a: Suggestion, b: Suggestion) => covered(b.macros) - covered(a.macros) || a.macros.kcal - b.macros.kcal;

  const bestOf = (food: Food): Suggestion | null => {
    const unit = food.units[0];
    if (!unit || unit.macros.kcal < MEAL_MIN_KCAL || unit.macros.kcal > remaining.kcal) return null;
    const options: Suggestion[] = [{ food, unit, addOns: [], macros: unit.macros }];
    for (const a of food.addOns) {
      if (a.macros.protein < PROTEIN_ADDON_MIN) continue;
      const macros = entryMacros(unit, 1, [a]);
      if (macros.kcal <= remaining.kcal) options.push({ food, unit, addOns: [a], macros });
    }
    return options.sort(better)[0];
  };

  const all = foods.filter((f) => !skip.has(f.id)).map(bestOf).filter((s): s is Suggestion => s !== null);
  const familiar = all.filter((s) => s.food.lastEatenAt !== null || s.food.isCombo);
  const pool = familiar.length >= n ? familiar : all;
  return pool.sort(better).slice(0, n);
}
