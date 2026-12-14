import { suggestDinner } from '../src/lib/suggest';
import { seedFoodList } from '../src/data/seedFoods';
import type { Food } from '../src/data/types';

const remaining = { kcal: 1020, protein: 92, carb: 99, fat: 33 };

test('three meal-sized options within the remaining budget, most protein first', () => {
  const r = suggestDinner(remaining, 92, seedFoodList());
  expect(r).toHaveLength(3);
  r.forEach((s) => expect(s.macros.kcal).toBeLessThanOrEqual(1020));
  r.forEach((s) => expect(s.macros.kcal).toBeGreaterThanOrEqual(250));
  const p = r.map((s) => s.macros.protein);
  expect([...p].sort((a, b) => b - a)).toEqual(p);
  expect(p[0]).toBeGreaterThanOrEqual(38);
});

const dish = (name: string, kcal: number, protein: number, lastEatenAt: string | null = null): Food => ({
  id: name, name, aliases: [], trust: 'custom', isCombo: false, components: [], favorite: false, lastEatenAt, addOns: [],
  units: [{ id: 'u1', label: '1 phần', grams: null, macros: { kcal, protein, carb: 0, fat: 0 }, mine: false }],
});

test('prefers dishes you have eaten before when there are enough of them', () => {
  const foods = [
    dish('Lạ nhiều đạm', 500, 60),
    dish('Quen 1', 500, 30, '2026-12-01T00:00:00Z'),
    dish('Quen 2', 450, 25, '2026-12-02T00:00:00Z'),
    dish('Quen 3', 400, 20, '2026-12-03T00:00:00Z'),
  ];
  expect(suggestDinner(remaining, 92, foods).map((s) => s.food.name)).toEqual(['Quen 1', 'Quen 2', 'Quen 3']);
});

test('once the protein gap is covered, the lighter dish ranks first', () => {
  const foods = [dish('Nặng', 650, 42, 'x'), dish('Nhẹ', 400, 30, 'x'), dish('Ít đạm', 380, 10, 'x')];
  expect(suggestDinner({ ...remaining, kcal: 900 }, 25, foods).map((s) => s.food.name)).toEqual(['Nhẹ', 'Nặng', 'Ít đạm']);
});

test('nothing fits a tiny budget', () => {
  expect(suggestDinner({ ...remaining, kcal: 200 }, 92, seedFoodList())).toEqual([]);
});
