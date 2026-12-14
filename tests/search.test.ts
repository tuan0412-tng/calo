import { foldVi, isDrink, searchFoods } from '../src/lib/search';
import { seedFoodList } from '../src/data/seedFoods';
import type { Food } from '../src/data/types';

const seed = seedFoodList();
const names = (foods: Food[]) => foods.map((f) => f.name);

test('folds đ and tones', () => {
  expect(foldVi('Đồ uống Phở Bò')).toBe('do uong pho bo');
  expect(foldVi('  Bún   bò  HUẾ ')).toBe('bun bo hue');
  expect(foldVi('Trứng ốp la')).toBe('trung op la');
});

test('typing without diacritics finds Vietnamese dishes', () => {
  expect(searchFoods(seed, 'pho bo')[0].name).toBe('Phở bò tái');
  expect(names(searchFoods(seed, 'com tam'))).toContain('Cơm tấm sườn trứng');
  expect(names(searchFoods(seed, 'banh mi'))).toContain('Bánh mì chả lụa');
  expect(names(searchFoods(seed, 'Phở Bò'))[0]).toBe('Phở bò tái');
});

test('aliases are searched', () => {
  expect(names(searchFoods(seed, 'ca phe'))).toContain('Cà phê sữa đá');
  expect(names(searchFoods(seed, 'cafe sua'))).toContain('Cà phê sữa đá');
});

test('"do uong" lists drinks', () => {
  const r = names(searchFoods(seed, 'do uong'));
  expect(r).toEqual(expect.arrayContaining(['Trà sữa trân châu', 'Cà phê sữa đá', 'Bia', 'Sữa tươi không đường']));
  expect(r).not.toContain('Dầu ăn');
});

const food = (name: string, lastEatenAt: string | null = null, aliases: string[] = []): Food => ({
  id: name, name, aliases, units: [], addOns: [], trust: 'custom', isCombo: false, components: [], favorite: false, lastEatenAt,
});

test('name-prefix beats word-prefix beats substring', () => {
  const foods = [food('Sữa bò'), food('Bò kho'), food('Thịt bò'), food('Cơm bò lúc lắc')];
  expect(names(searchFoods(foods, 'bo'))).toEqual(['Bò kho', 'Sữa bò', 'Thịt bò', 'Cơm bò lúc lắc']);
  const sub = [food('Combo trưa'), food('Bò nướng')];
  expect(names(searchFoods(sub, 'bo'))).toEqual(['Bò nướng', 'Combo trưa']);
});

test('recently eaten breaks ties', () => {
  const foods = [food('Phở gà', '2026-12-01T12:00:00Z'), food('Phở bò', '2026-12-20T12:00:00Z'), food('Phở cuốn')];
  expect(names(searchFoods(foods, 'pho'))).toEqual(['Phở bò', 'Phở gà', 'Phở cuốn']);
});

test('words can match in any position', () => {
  expect(names(searchFoods(seed, 'suon trung'))).toContain('Cơm tấm sườn trứng');
  expect(searchFoods(seed, 'zzz')).toEqual([]);
});

test('empty query lists recently eaten first, limited', () => {
  const foods = [food('A'), food('B', '2026-12-01T00:00:00Z'), food('C', '2026-12-10T00:00:00Z')];
  expect(names(searchFoods(foods, ''))).toEqual(['C', 'B', 'A']);
  expect(searchFoods(seed, '', 5)).toHaveLength(5);
});

test('isDrink: by alias tag or by drink-like units', () => {
  const byName = Object.fromEntries(seed.map((f) => [f.name, f]));
  expect(isDrink(byName['Bia'])).toBe(true);
  expect(isDrink(byName['Trà sữa trân châu'])).toBe(true);
  expect(isDrink(byName['Phở bò tái'])).toBe(false);
  expect(isDrink(byName['Dầu ăn'])).toBe(false);
  expect(isDrink(food('Nước mía', null, ['đồ uống']))).toBe(true);
});
