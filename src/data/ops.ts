import type { Store } from './store';
import type { Entry, Meal, NewEntry } from './types';

export function toNewEntry(e: Entry, overrides: Partial<NewEntry> = {}): NewEntry {
  return {
    date: e.date,
    meal: e.meal,
    foodId: e.foodId,
    name: e.name,
    unitLabel: e.unitLabel,
    qty: e.qty,
    addOns: [...e.addOns],
    macros: { ...e.macros },
    ...overrides,
  };
}

/** Chép một bữa (hoặc cả ngày) sang ngày khác, giữ nguyên bữa. */
export async function copyMeal(store: Store, from: string, meal: Meal | 'all', to: string): Promise<Entry[]> {
  const source = (await store.listEntries(from, from)).filter((e) => meal === 'all' || e.meal === meal);
  const copied: Entry[] = [];
  for (const e of source) copied.push(await store.addEntry(toNewEntry(e, { date: to })));
  return copied;
}
