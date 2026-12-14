import type { AddOn, Component, Food, Macros, Unit } from '../data/types';

const ZERO: Macros = { kcal: 0, protein: 0, carb: 0, fat: 0 };
const roundAll = (m: Macros): Macros => ({
  kcal: Math.round(m.kcal),
  protein: Math.round(m.protein),
  carb: Math.round(m.carb),
  fat: Math.round(m.fat),
});

export function sumMacros(list: Macros[]): Macros {
  return list.reduce(
    (s, m) => ({ kcal: s.kcal + m.kcal, protein: s.protein + m.protein, carb: s.carb + m.carb, fat: s.fat + m.fat }),
    ZERO,
  );
}

/** Số của một lần ghi: khẩu phần × số lượng, cộng các món thêm (mỗi món thêm tính một lần). */
export function entryMacros(unit: Unit, qty: number, addOns: AddOn[]): Macros {
  const base = unit.macros;
  const extra = sumMacros(addOns.map((a) => a.macros));
  return roundAll({
    kcal: base.kcal * qty + extra.kcal,
    protein: base.protein * qty + extra.protein,
    carb: base.carb * qty + extra.carb,
    fat: base.fat * qty + extra.fat,
  });
}

/** Tổng các thành phần của món ghép. */
export function componentsTotal(components: Component[]): Macros {
  return roundAll(sumMacros(components.map((c) => c.macros)));
}

/** Đổi khẩu phần của món đã ghi: chia tỉ lệ theo số lượng mới. */
export function scaleMacros(m: Macros, fromQty: number, toQty: number): Macros {
  const f = toQty / fromQty;
  return roundAll({ kcal: m.kcal * f, protein: m.protein * f, carb: m.carb * f, fat: m.fat * f });
}

/** Khẩu phần mặc định khi ghi: khẩu phần "của tôi" (đã tự cân) nếu có, không thì khẩu phần đầu tiên. */
export function defaultUnit(food: Pick<Food, 'units'>): Unit | undefined {
  return food.units.find((u) => u.mine) ?? food.units[0];
}

const gramsFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** Tên khẩu phần để hiển thị: "1 chén của tôi · 160 g" cho khẩu phần tự cân. */
export function unitText(u: Unit): string {
  if (!u.mine) return u.label;
  return u.grams ? `${u.label} của tôi · ${gramsFmt.format(u.grams)} g` : `${u.label} của tôi`;
}
