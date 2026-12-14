import type { Food, Macros, Unit } from '../data/types';

export interface Suggestion {
  food: Food;
  unit: Unit;
  macros: Macros;
}

/** Món cỡ một bữa: từ 250 kcal trở lên. */
const MEAL_MIN_KCAL = 250;

/**
 * Gợi ý bữa tối vừa ngân sách. Lấy từ món đã từng ăn và bữa quen nếu đủ n món, không thì từ cả kho.
 * Xếp theo phần protein lấp được khoảng thiếu (tối đa bằng khoảng thiếu), hoà thì món nhẹ calo hơn lên trước.
 */
export function suggestDinner(remaining: Macros, proteinGap: number, foods: Food[], n = 3): Suggestion[] {
  const fits = (f: Food) => {
    const u = f.units[0];
    return !!u && u.macros.kcal >= MEAL_MIN_KCAL && u.macros.kcal <= remaining.kcal;
  };
  const familiar = foods.filter((f) => (f.lastEatenAt !== null || f.isCombo) && fits(f));
  const pool = familiar.length >= n ? familiar : foods.filter(fits);
  const covered = (f: Food) => Math.min(f.units[0].macros.protein, Math.max(0, proteinGap));
  return pool
    .slice()
    .sort((a, b) => covered(b) - covered(a) || a.units[0].macros.kcal - b.units[0].macros.kcal)
    .slice(0, n)
    .map((food) => ({ food, unit: food.units[0], macros: food.units[0].macros }));
}
