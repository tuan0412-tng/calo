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

const withAddOn = (f: Food, label: string, kcal: number, protein: number): Food => ({
  ...f,
  addOns: [...f.addOns, { label, macros: { kcal, protein, carb: 0, fat: 0 } }],
});

test('a protein add-on is suggested when it closes more of the gap and still fits', () => {
  const pho = withAddOn(dish('Phở bò tái', 420, 26, 'x'), '+ 2 trứng luộc', 150, 12);
  const [s] = suggestDinner(remaining, 92, [pho]);
  expect(s.addOns.map((a) => a.label)).toEqual(['+ 2 trứng luộc']);
  expect(s.macros).toMatchObject({ kcal: 570, protein: 38 });
});

test('no add-on when the dish alone covers the gap or the add-on would bust the budget', () => {
  const pho = withAddOn(dish('Phở bò tái', 420, 26, 'x'), '+ 2 trứng luộc', 150, 12);
  expect(suggestDinner(remaining, 20, [pho])[0].addOns).toEqual([]);
  expect(suggestDinner({ ...remaining, kcal: 500 }, 92, [pho])[0].addOns).toEqual([]);
});

test('add-ons with little protein are never suggested', () => {
  const pho = withAddOn(dish('Phở bò tái', 420, 26, 'x'), '+ thêm bánh', 110, 2);
  expect(suggestDinner(remaining, 92, [pho])[0].addOns).toEqual([]);
});

test('dishes already eaten that day are left out', () => {
  const foods = [dish('Cơm tấm', 780, 38, 'x'), dish('Cơm gà', 650, 42, 'x'), dish('Phở', 420, 26, 'x'), dish('Bún', 510, 28, 'x')];
  expect(suggestDinner(remaining, 92, foods, { exclude: ['Cơm tấm'] }).map((s) => s.food.name)).toEqual(['Cơm gà', 'Bún', 'Phở']);
});
