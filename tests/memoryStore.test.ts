import { MemoryStore } from '../src/data/memoryStore';
import { copyMeal } from '../src/data/ops';
import { SEED_FOODS } from '../src/data/seedFoods';
import type { Food, NewEntry } from '../src/data/types';

const pho: Food = {
  id: '', name: 'Phở bò tái', aliases: [], trust: 'reference', isCombo: false, components: [], favorite: false,
  lastEatenAt: null, addOns: [],
  units: [{ id: 'u1', label: 'tô vừa', grams: 520, macros: { kcal: 420, protein: 26, carb: 55, fat: 10 }, mine: false }],
};
const entryOf = (food: Food, date: string, meal: NewEntry['meal'] = 'lunch'): NewEntry => ({
  date, meal, foodId: food.id, name: food.name, unitLabel: 'tô vừa', qty: 1, addOns: [], macros: { ...food.units[0].macros },
});

async function signedIn() {
  const s = new MemoryStore({ now: () => new Date('2026-12-24T05:40:00Z') });
  await s.signIn('ban@calo.app', 'mat-khau');
  return s;
}

test('an entry keeps its snapshot after the food is edited', async () => {
  const s = await signedIn();
  const food = await s.saveFood(pho);
  expect(food.id).not.toBe('');
  const e = await s.addEntry(entryOf(food, '2026-12-24'));
  await s.saveFood({ ...food, units: [{ ...food.units[0], macros: { kcal: 999, protein: 1, carb: 1, fat: 1 } }] });
  const [listed] = await s.listEntries('2026-12-24', '2026-12-24');
  expect(listed.id).toBe(e.id);
  expect(listed.macros).toEqual({ kcal: 420, protein: 26, carb: 55, fat: 10 });
  expect(listed.createdAt).toBe('2026-12-24T05:40:00.000Z');
});

test('logging a food marks it as eaten', async () => {
  const s = await signedIn();
  const food = await s.saveFood(pho);
  await s.addEntry(entryOf(food, '2026-12-24'));
  const [after] = await s.listFoods();
  expect(after.lastEatenAt).toBe('2026-12-24T05:40:00.000Z');
});

test('listEntries is inclusive and ordered by date, then time logged', async () => {
  const s = await signedIn();
  const food = await s.saveFood(pho);
  await s.addEntry(entryOf(food, '2026-12-25'));
  await s.addEntry(entryOf(food, '2026-12-23'));
  await s.addEntry(entryOf(food, '2026-12-24', 'dinner'));
  await s.addEntry(entryOf(food, '2026-12-26'));
  expect((await s.listEntries('2026-12-23', '2026-12-25')).map((e) => e.date)).toEqual(['2026-12-23', '2026-12-24', '2026-12-25']);
});

test('copyMeal duplicates one meal of a day with new ids', async () => {
  const s = await signedIn();
  const food = await s.saveFood(pho);
  const a = await s.addEntry(entryOf(food, '2026-12-23', 'lunch'));
  await s.addEntry(entryOf(food, '2026-12-23', 'dinner'));
  const copied = await copyMeal(s, '2026-12-23', 'lunch', '2026-12-24');
  expect(copied).toHaveLength(1);
  expect(copied[0].id).not.toBe(a.id);
  expect(copied[0]).toMatchObject({ date: '2026-12-24', meal: 'lunch', name: 'Phở bò tái', macros: a.macros });
  expect(await copyMeal(s, '2026-12-23', 'all', '2026-12-25')).toHaveLength(2);
});

test('delete then restore brings the same entry back', async () => {
  const s = await signedIn();
  const food = await s.saveFood(pho);
  const e = await s.addEntry(entryOf(food, '2026-12-24'));
  await s.deleteEntry(e.id);
  expect(await s.listEntries('2026-12-24', '2026-12-24')).toEqual([]);
  await s.restoreEntry(e);
  expect(await s.listEntries('2026-12-24', '2026-12-24')).toEqual([e]);
});

test('weights, days and measurements are saved per date (upsert)', async () => {
  const s = await signedIn();
  await s.saveWeight({ date: '2026-12-24', kg: 67.6 });
  await s.saveWeight({ date: '2026-12-24', kg: 67.4 });
  await s.saveWeight({ date: '2026-12-23', kg: 68.1 });
  expect(await s.listWeights()).toEqual([{ date: '2026-12-23', kg: 68.1 }, { date: '2026-12-24', kg: 67.4 }]);
  await s.deleteWeight('2026-12-23');
  expect(await s.listWeights()).toHaveLength(1);
  await s.saveDay({ date: '2026-12-24', trained: true, complete: false, mode: 'normal' });
  await s.saveDay({ date: '2026-12-24', trained: true, complete: true, mode: 'normal' });
  expect(await s.listDays()).toEqual([{ date: '2026-12-24', trained: true, complete: true, mode: 'normal' }]);
  await s.saveMeasurement({ date: '2026-12-24', waistCm: 89, neckCm: 37 });
  expect(await s.listMeasurements()).toEqual([{ date: '2026-12-24', waistCm: 89, neckCm: 37 }]);
});

test('seedFoods adds the starter list once', async () => {
  const s = await signedIn();
  expect(await s.seedFoods()).toBe(SEED_FOODS.length);
  expect(await s.seedFoods()).toBe(0);
  expect(await s.listFoods()).toHaveLength(SEED_FOODS.length);
});

test('export then import into an empty store round-trips everything', async () => {
  const s = await signedIn();
  await s.seedFoods();
  const [food] = await s.listFoods();
  await s.addEntry(entryOf(food, '2026-12-24'));
  await s.saveWeight({ date: '2026-12-24', kg: 67.4 });
  await s.saveDay({ date: '2026-12-24', trained: true, complete: true, mode: 'normal' });
  await s.saveCheckin({
    weekStart: '2027-01-04', avgKcal: 1850, avgProtein: 112, daysComplete: 14, trendStart: 67.2, trendEnd: 66.6,
    tdee: 2180, proposedKcal: 1700, status: 'accepted',
  });
  await s.saveProfile({
    sex: 'male', birthYear: 2004, heightCm: 164, goalKg: 60, activity: 1.465, rate: 'medium',
    targets: { kcal: 1800, protein: 130, carb: 195, fat: 55 }, tdee: 2300, checkinWeekday: 1, reminders: ['13:00', '20:30'],
    goalWaistCm: 82, startDate: '2026-12-14',
  });
  const backup = await s.exportAll();
  const t = await signedIn();
  await t.importAll(backup);
  const again = await t.exportAll();
  expect({ ...again, exportedAt: '' }).toEqual({ ...backup, exportedAt: '' });
});

test('import replaces existing data instead of merging', async () => {
  const s = await signedIn();
  await s.saveWeight({ date: '2026-12-01', kg: 70 });
  const empty = await (await signedIn()).exportAll();
  await s.importAll(empty);
  expect(await s.listWeights()).toEqual([]);
});

test('sign-in errors and auth events', async () => {
  const s = new MemoryStore({ password: 'dung' });
  const seen: (string | null)[] = [];
  s.onAuthChange((x) => seen.push(x?.email ?? null));
  await expect(s.signIn('ban@calo.app', 'sai')).rejects.toThrow('Sai email hoặc mật khẩu');
  expect(await s.getSession()).toBeNull();
  await s.signIn('ban@calo.app', 'dung');
  expect(await s.getSession()).toEqual({ email: 'ban@calo.app' });
  await s.signOut();
  expect(seen).toEqual(['ban@calo.app', null]);
});

test('data calls require a session', async () => {
  const s = new MemoryStore();
  await expect(s.listFoods()).rejects.toThrow(/đăng nhập/);
});

test('demo store: signed in, today has only the Cơm tấm lunch, three weeks of weigh-ins', async () => {
  const s = MemoryStore.demo(() => new Date('2026-12-24T09:00:00Z'));
  expect(await s.getSession()).toEqual({ email: 'demo@calo.app' });
  const today = await s.listEntries('2026-12-24', '2026-12-24');
  expect(today.map((e) => [e.meal, e.name, e.macros.kcal])).toEqual([['lunch', 'Cơm tấm sườn trứng', 780]]);
  expect((await s.getProfile())?.startDate).toBe('2026-12-03');
  expect((await s.listWeights()).length).toBeGreaterThanOrEqual(15);
  expect((await s.listDays()).filter((d) => d.complete).length).toBeGreaterThanOrEqual(19);
});
