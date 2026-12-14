import { INGREDIENTS, isIngredientId } from '../src/data/ingredients';
import { searchFoods } from '../src/lib/search';

const top = (q: string, n = 3) => searchFoods(INGREDIENTS, q, n).map((f) => f.name);

test('raw cuts are found by the words people actually type', () => {
  expect(top('ba chi')).toContain('Thịt heo ba chỉ (sống)');
  expect(top('ba roi')).toContain('Thịt heo ba chỉ (sống)');
  expect(top('thit lon ba chi')).toContain('Thịt heo ba chỉ (sống)');
  expect(top('nac mong')).toContain('Thịt heo nạc đùi / nạc mông (sống)');
  expect(top('suon non')).toContain('Sườn non heo (sống)');
  expect(top('ma dui ga')).toContain('Má đùi gà bỏ da (sống)');
  expect(top('uc ga')).toContain('Ức gà bỏ da (sống)');
  expect(top('bap bo')).toContain('Bắp bò (sống)');
  expect(top('than bo')).toContain('Thăn bò (sống)');
  expect(top('rau muong')).toContain('Rau muống (sống)');
  expect(top('bong cai')).toContain('Bông cải xanh (sống)');
});

test('every ingredient is a reference item per 100 g with sane numbers', () => {
  const ids = new Set(INGREDIENTS.map((f) => f.id));
  const names = new Set(INGREDIENTS.map((f) => f.name));
  expect(ids.size).toBe(INGREDIENTS.length);
  expect(names.size).toBe(INGREDIENTS.length);
  expect(INGREDIENTS.length).toBeGreaterThanOrEqual(60);
  for (const f of INGREDIENTS) {
    expect(isIngredientId(f.id)).toBe(true);
    expect(f.trust).toBe('reference');
    const [u] = f.units;
    expect(u).toMatchObject({ label: '100 g', grams: 100 });
    // kcal phải khớp đạm/bột/béo theo 4-4-9 (rau có chất xơ nên lệch thêm vài kcal) — bắt lỗi gõ nhầm số
    const { kcal, protein, carb, fat } = u.macros;
    const atwater = 4 * protein + 4 * carb + 9 * fat;
    expect(Math.abs(atwater - kcal), `${f.name}: ${kcal} vs ${atwater.toFixed(0)}`).toBeLessThanOrEqual(Math.max(0.18 * kcal, 10));
  }
});

test('bone-in cuts also come per 100 g weighed with the bone', () => {
  const ribs = INGREDIENTS.find((f) => f.name === 'Sườn non heo (sống)')!;
  expect(ribs.units[1]).toMatchObject({ label: '100 g cả xương', grams: 100 });
  // USDA: xương chiếm 30% → 100 g cả xương = 70 g thịt
  expect(ribs.units[1].macros.kcal).toBe(Math.round(ribs.units[0].macros.kcal * 0.7));
});

test('library ids never look like ingredient ids', () => {
  expect(isIngredientId('3f2a1c9e-0000-4000-8000-000000000000')).toBe(false);
  expect(isIngredientId('')).toBe(false);
});
