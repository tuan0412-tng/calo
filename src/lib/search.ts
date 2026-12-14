import type { Food } from '../data/types';

/** Bỏ dấu tiếng Việt để so khớp: "Đồ uống Phở Bò" → "do uong pho bo". */
export function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const DRINK_TAG = 'do uong';
const DRINK_UNIT = /(^|[\s,(])(ly|lon|chai|ml)(?=$|[\s,)])/u;

/** Đồ uống: có tag "đồ uống" trong tên gọi khác, hoặc khẩu phần là ly / lon / chai / ml. */
export function isDrink(food: Food): boolean {
  return (
    food.aliases.some((a) => foldVi(a) === DRINK_TAG) ||
    food.units.some((u) => DRINK_UNIT.test(u.label.normalize('NFC').toLowerCase()))
  );
}

function score(food: Food, q: string, words: string[]): number {
  const hays = [food.name, ...food.aliases].map(foldVi);
  if (isDrink(food)) hays.push(DRINK_TAG);
  let best = 0;
  for (const h of hays) {
    if (h.startsWith(q)) return 3;
    if ((' ' + h).includes(' ' + q)) best = Math.max(best, 2);
    else if (h.includes(q)) best = Math.max(best, 1);
    else if (words.length > 1 && words.every((w) => (' ' + h).includes(' ' + w))) best = Math.max(best, 0.5);
  }
  return best;
}

const eatenAt = (f: Food) => (f.lastEatenAt ? Date.parse(f.lastEatenAt) || 0 : -1);

/** Tìm món không cần gõ dấu. Ưu tiên: khớp đầu tên > đầu một chữ > nằm giữa; hoà thì món vừa ăn gần đây lên trước. */
export function searchFoods(foods: Food[], query: string, limit = 20): Food[] {
  const q = foldVi(query);
  const ranked = foods.map((food, i) => ({ food, i, s: q ? score(food, q, q.split(' ')) : 1 }));
  return ranked
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || eatenAt(b.food) - eatenAt(a.food) || a.i - b.i)
    .slice(0, limit)
    .map((r) => r.food);
}
