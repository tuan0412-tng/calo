import { MemoryStore } from '../src/data/memoryStore';
import { createMcp, type McpData } from '../src/mcp/server';
import { FIXED_NOW } from './helpers';

type Json = Record<string, any>;

function setup() {
  const store = MemoryStore.demo(FIXED_NOW);
  const mcp = createMcp({ data: store as McpData, now: FIXED_NOW });
  let id = 0;
  const rpc = async (method: string, params?: Json) => (await mcp({ jsonrpc: '2.0', id: ++id, method, params })) as Json;
  const call = async (name: string, args: Json = {}) => {
    const res = await rpc('tools/call', { name, arguments: args });
    const result = res.result as { content: { text: string }[]; isError?: boolean };
    return { error: !!result.isError, text: result.content[0].text, json: () => JSON.parse(result.content[0].text) as Json };
  };
  return { store, mcp, rpc, call };
}

test('handshake: initialize, tools/list, and notifications get no reply', async () => {
  const { rpc, mcp } = setup();
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  expect(init.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'calo' }, capabilities: { tools: {} } });
  expect(init.result.instructions).toMatch(/search_foods/);
  expect(await mcp({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
  const names = (await rpc('tools/list')).result.tools.map((t: Json) => t.name);
  expect(names).toEqual(['get_day', 'search_foods', 'log_food', 'log_custom', 'delete_entry', 'log_weight', 'get_history']);
  expect((await rpc('nope')).error).toMatchObject({ code: -32601 });
});

test('get_day: what was eaten today, targets and what is left', async () => {
  const { call, store } = setup();
  const day = (await call('get_day')).json();
  const entries = await store.listEntries('2026-12-24', '2026-12-24');
  const eaten = entries.reduce((s, e) => s + e.macros.kcal, 0);
  expect(day).toMatchObject({ date: '2026-12-24', label: 'Thứ Năm, 24/12', targets: { kcal: 1800, protein: 130 } });
  expect(day.eaten.kcal).toBe(eaten);
  expect(day.left.kcal).toBe(1800 - eaten);
  expect(day.meals.lunch.map((e: Json) => e.name)).toContain('Cơm tấm sườn trứng');
});

test('search_foods finds library dishes and raw cuts', async () => {
  const { call } = setup();
  const raw = (await call('search_foods', { query: 'ba chi' })).json();
  expect(raw.results[0]).toMatchObject({ name: 'Thịt heo ba chỉ (sống)', source: 'nguyên liệu (USDA)' });
  expect(raw.results[0].id).toMatch(/^ing:/);
  expect(raw.results[0].units[0]).toMatchObject({ label: '100 g', grams: 100, kcal: 518 });
  const lib = (await call('search_foods', { query: 'pho bo' })).json();
  expect(lib.results.map((r: Json) => r.name)).toEqual(['Phở bò tái', 'Phở bò chín']);
  expect(lib.results[0].source).toBe('kho món');
  expect(lib.results[0].add_ons).toContain('+ 2 trứng luộc');
});

test('log_food: 150 g raw ba chỉ for lunch, copied into the library only once', async () => {
  const { call, store } = setup();
  const res = (await call('log_food', { food_id: 'ing:thit-heo-ba-chi-song', grams: 150, meal: 'lunch' })).json();
  expect(res.logged).toMatchObject({ name: 'Thịt heo ba chỉ (sống)', amount: '150 g', kcal: 777, meal: 'Trưa', date: '2026-12-24' });
  expect(res.today.left.kcal).toBeDefined();
  await call('log_food', { food_id: 'ing:thit-heo-ba-chi-song', grams: 100, meal: 'dinner' });
  const copies = (await store.listFoods()).filter((f) => f.name === 'Thịt heo ba chỉ (sống)');
  expect(copies).toHaveLength(1);
  const logged = (await store.listEntries('2026-12-24', '2026-12-24')).filter((e) => e.name === 'Thịt heo ba chỉ (sống)');
  expect(logged.map((e) => [e.meal, e.qty, e.macros.kcal, e.foodId])).toEqual([
    ['lunch', 1.5, 777, copies[0].id],
    ['dinner', 1, 518, copies[0].id],
  ]);
});

test('log_food: a library dish by unit name, portions and add-ons, on another day', async () => {
  const { call, store } = setup();
  const pho = (await store.listFoods()).find((f) => f.name === 'Phở bò tái')!;
  const res = await call('log_food', { food_id: pho.id, unit: 'tô lớn', qty: 1, add_ons: ['+ 2 trứng luộc'], meal: 'tối', date: '2026-12-23' });
  expect(res.error).toBe(false);
  const [e] = (await store.listEntries('2026-12-23', '2026-12-23')).filter((x) => x.name === 'Phở bò tái');
  expect(e).toMatchObject({ meal: 'dinner', unitLabel: 'tô lớn', qty: 1, addOns: ['+ 2 trứng luộc'], macros: { kcal: 690, protein: 45 } });
});

test('log_food explains bad input instead of guessing', async () => {
  const { call, store } = setup();
  expect((await call('log_food', { food_id: 'khong-co', qty: 1, meal: 'lunch' })).text).toMatch(/search_foods/);
  const bun = (await store.listFoods()).find((f) => f.name === 'Bún bò Huế')!;
  const r = await call('log_food', { food_id: bun.id, grams: 300, meal: 'lunch' });
  expect(r.error).toBe(true);
  expect(r.text).toMatch(/không biết .*gram/i);
  expect((await call('log_food', { food_id: bun.id, qty: 1, meal: 'sáng sớm' })).text).toMatch(/lunch, dinner, extra/);
  expect((await call('log_food', { food_id: bun.id, qty: 0, meal: 'lunch' })).error).toBe(true);
});

test('log_custom, delete_entry and log_weight', async () => {
  const { call, store } = setup();
  const res = (await call('log_custom', { name: 'Bánh tráng trộn', kcal: 350, protein: 8, meal: 'extra', amount: '1 bịch' })).json();
  const [e] = (await store.listEntries('2026-12-24', '2026-12-24')).filter((x) => x.name === 'Bánh tráng trộn');
  expect(e).toMatchObject({ foodId: null, unitLabel: '1 bịch', macros: { kcal: 350, protein: 8, carb: 0, fat: 0 } });
  expect(res.logged.id).toBe(e.id);
  expect((await call('delete_entry', { id: e.id })).json()).toMatchObject({ deleted: { name: 'Bánh tráng trộn', kcal: 350 } });
  expect((await store.listEntries('2026-12-24', '2026-12-24')).some((x) => x.name === 'Bánh tráng trộn')).toBe(false);
  expect((await call('delete_entry', { id: e.id })).error).toBe(true);
  await call('log_weight', { kg: 67.4 });
  expect((await store.listWeights()).find((w) => w.date === '2026-12-24')?.kg).toBe(67.4);
  expect((await call('log_weight', { kg: 500 })).error).toBe(true);
});

test('get_history: day totals and weights for the last days', async () => {
  const { call } = setup();
  const h = (await call('get_history', { days: 3 })).json();
  expect(h.days.map((d: Json) => d.date)).toEqual(['2026-12-22', '2026-12-23', '2026-12-24']);
  expect(h.days[2].kcal).toBeGreaterThan(0);
  expect(h).toHaveProperty('average_kcal');
});
