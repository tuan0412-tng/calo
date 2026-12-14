import { componentsTotal, defaultUnit, entryMacros, scaleMacros, sumMacros, unitText } from '../src/lib/portion';
import type { Food, Unit } from '../src/data/types';

const phoToVua: Unit = { id: 'u1', label: 'tô vừa', grams: 520, macros: { kcal: 420, protein: 26, carb: 55, fat: 10 }, mine: false };
const eggs = { label: '+ 2 trứng luộc', macros: { kcal: 150, protein: 12, carb: 1, fat: 10 } };

test('add-ons are added once, on top of the portion', () => {
  expect(entryMacros(phoToVua, 1, [eggs])).toEqual({ kcal: 570, protein: 38, carb: 56, fat: 20 });
  expect(entryMacros(phoToVua, 2, [eggs])).toEqual({ kcal: 990, protein: 64, carb: 111, fat: 30 });
});

test('portion multiplier scales and rounds to whole numbers', () => {
  expect(entryMacros(phoToVua, 1.5, [])).toEqual({ kcal: 630, protein: 39, carb: 83, fat: 15 });
  expect(entryMacros(phoToVua, 0.5, [])).toEqual({ kcal: 210, protein: 13, carb: 28, fat: 5 });
});

test('sumMacros and componentsTotal', () => {
  const parts = [
    { foodId: null, name: 'Cơm tấm', amount: '200 g', macros: { kcal: 260, protein: 4, carb: 57, fat: 1 } },
    { foodId: null, name: 'Sườn nướng', amount: '1 miếng · 120 g', macros: { kcal: 300, protein: 28, carb: 6, fat: 18 } },
    { foodId: null, name: 'Trứng ốp la', amount: '1 quả', macros: { kcal: 90, protein: 6, carb: 1, fat: 7 } },
    { foodId: null, name: 'Mỡ hành + đồ chua', amount: '1 phần', macros: { kcal: 70, protein: 0, carb: 3, fat: 6 } },
    { foodId: null, name: 'Nước mắm pha', amount: '3 muỗng', macros: { kcal: 60, protein: 0, carb: 15, fat: 0 } },
  ];
  expect(componentsTotal(parts)).toEqual({ kcal: 780, protein: 38, carb: 82, fat: 32 });
  expect(sumMacros([])).toEqual({ kcal: 0, protein: 0, carb: 0, fat: 0 });
});

test('scaleMacros changes a logged entry to a new portion', () => {
  expect(scaleMacros({ kcal: 780, protein: 38, carb: 92, fat: 30 }, 1, 1.5)).toEqual({ kcal: 1170, protein: 57, carb: 138, fat: 45 });
  expect(scaleMacros({ kcal: 570, protein: 38, carb: 56, fat: 20 }, 2, 1)).toEqual({ kcal: 285, protein: 19, carb: 28, fat: 10 });
});

test('a unit marked "của tôi" is the default and reads with its grams', () => {
  const bowl: Unit = { id: 'u2', label: '1 chén', grams: 160, macros: { kcal: 210, protein: 4, carb: 46, fat: 0 }, mine: true };
  const rice = { units: [phoToVua, bowl] } as Food;
  expect(defaultUnit(rice)).toBe(bowl);
  expect(defaultUnit({ units: [phoToVua] } as Food)).toBe(phoToVua);
  expect(unitText(bowl)).toBe('1 chén của tôi · 160 g');
  expect(unitText({ ...bowl, grams: null })).toBe('1 chén của tôi');
  expect(unitText(phoToVua)).toBe('tô vừa');
});
