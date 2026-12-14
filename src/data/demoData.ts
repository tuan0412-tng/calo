/** Dữ liệu mẫu 3 tuần cho bản demo (VITE_DEMO=1) và ảnh chụp kiểm tra. Cố định theo seed nên lần nào cũng giống nhau. */
import { addDays, weekdayOf } from '../lib/format';
import { entryMacros } from '../lib/portion';
import { seedFoodList } from './seedFoods';
import type { Backup, Day, Entry, Food, Meal, Weight } from './types';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LUNCH = ['Cơm tấm sườn trứng', 'Cơm gà xé + canh', 'Cơm VP thường ngày', 'Bún bò Huế'];
const DINNER = ['Phở bò tái', 'Cơm tấm bì chả', 'Bún thịt nướng', 'Phở gà'];

export function buildDemo(today: string): Backup {
  const rand = mulberry32(20261214);
  const foods: Food[] = seedFoodList().map((f, i) => ({ ...f, id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}` }));
  const food = (name: string) => foods.find((f) => f.name === name)!;
  const start = addDays(today, -21);
  const entries: Entry[] = [];
  const weights: Weight[] = [];
  const days: Day[] = [];
  let n = 0;

  const log = (date: string, meal: Meal, name: string, hourUtc: number, addOnLabels: string[] = []) => {
    const f = food(name);
    const addOns = f.addOns.filter((a) => addOnLabels.includes(a.label));
    const createdAt = `${date}T${String(hourUtc).padStart(2, '0')}:${String(10 + (n % 40)).padStart(2, '0')}:00.000Z`;
    entries.push({
      id: `00000000-0000-4000-9000-${String(++n).padStart(12, '0')}`,
      date, meal, foodId: f.id, name: f.name, unitLabel: f.units[0].label, qty: 1,
      addOns: addOns.map((a) => a.label), macros: entryMacros(f.units[0], 1, addOns), createdAt,
    });
    if (!f.lastEatenAt || f.lastEatenAt < createdAt) f.lastEatenAt = createdAt;
  };

  for (let i = 0; i <= 21; i++) {
    const date = addDays(start, i);
    const trend = 68 - (1.4 * i) / 21;
    if (i === 0 || rand() > 0.12) weights.push({ date, kg: Math.round((trend + (rand() - 0.5) * 1.0) * 10) / 10 });
    if (date === today) {
      log(date, 'lunch', 'Cơm tấm sườn trứng', 5);
      continue;
    }
    if (i % 2 === 0) log(date, 'extra', 'Sáng protein', 0);
    log(date, 'lunch', LUNCH[i % 4], 5);
    if (i % 3 === 0) log(date, 'extra', 'Cà phê sữa đá', 7);
    log(date, 'dinner', DINNER[(i + 1) % 4], 12, i % 2 ? ['+ 2 trứng luộc'] : ['+ nước béo']);
    if (i % 5 === 2) log(date, 'extra', 'Trà sữa trân châu', 9);
    const wd = weekdayOf(date);
    days.push({ date, trained: [1, 3, 5, 6].includes(wd), complete: i !== 9, mode: 'normal' });
  }

  return {
    version: 1,
    exportedAt: `${today}T00:00:00.000Z`,
    profile: {
      sex: 'male', birthYear: 2004, heightCm: 164, goalKg: 60, activity: 1.465, rate: 'medium',
      targets: { kcal: 1800, protein: 130, carb: 195, fat: 55 }, tdee: 2300, checkinWeekday: 1,
      reminders: ['13:00', '20:30'], goalWaistCm: 82, startDate: start,
    },
    foods,
    entries,
    weights,
    measurements: [
      { date: addDays(start, 0), waistCm: 91, neckCm: 37 },
      { date: addDays(start, 7), waistCm: 90, neckCm: 37 },
      { date: addDays(start, 14), waistCm: 89, neckCm: 37 },
    ],
    days,
    checkins: [],
  };
}
