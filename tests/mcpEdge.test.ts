import { vi } from 'vitest';
import { route, type EdgeEnv } from '../src/mcp/edge';
import { restData } from '../src/mcp/rest';

const U = '11111111-1111-4111-8111-111111111111';
const TOKEN = 'k'.repeat(32);
const ENV: EdgeEnv = { url: 'https://abc.supabase.co', key: 'service-key', token: TOKEN, userId: U };

type Call = { method: string; url: string; headers: Record<string, string>; body: unknown };

/** PostgREST giả: ghi lại mọi request, trả lời theo bảng */
function fakeRest(reply: (c: Call) => unknown = () => []) {
  const calls: Call[] = [];
  const fetchFn = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const c: Call = {
      method: init.method ?? 'GET',
      url: String(input),
      headers: Object.fromEntries(new Headers(init.headers).entries()),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(c);
    const out = reply(c);
    return new Response(out === undefined ? null : JSON.stringify(out), { status: out === undefined ? 204 : 200 });
  });
  return { calls, fetchFn: fetchFn as unknown as typeof fetch };
}

const post = (body: unknown, token = TOKEN) =>
  new Request(`https://abc.supabase.co/functions/v1/calo-mcp/${token}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body),
  });

test('the connector only answers its secret address', async () => {
  const { fetchFn, calls } = fakeRest();
  expect((await route(post({ jsonrpc: '2.0', id: 1, method: 'ping' }, 'sai'), ENV, fetchFn)).status).toBe(404);
  expect((await route(new Request(`https://abc.supabase.co/calo-mcp/${TOKEN}`), ENV, fetchFn)).status).toBe(405);
  const ok = await route(post({ jsonrpc: '2.0', id: 1, method: 'ping' }), ENV, fetchFn);
  expect(ok.status).toBe(200);
  expect(await ok.json()).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
  expect(calls).toHaveLength(0);
});

test('a short or missing secret refuses to run at all', async () => {
  const { fetchFn } = fakeRest();
  const r = await route(post({ jsonrpc: '2.0', id: 1, method: 'ping' }, 'abc'), { ...ENV, token: 'abc' }, fetchFn);
  expect(r.status).toBe(500);
  expect(await r.text()).toMatch(/CALO_MCP_TOKEN/);
});

test('notifications get 202 with no body', async () => {
  const { fetchFn } = fakeRest();
  const r = await route(post({ jsonrpc: '2.0', method: 'notifications/initialized' }), ENV, fetchFn);
  expect(r.status).toBe(202);
  expect(await r.text()).toBe('');
});

test('without CALO_USER_ID the only account in the app is used', async () => {
  const { fetchFn, calls } = fakeRest((c) => (c.url.includes('/profiles?select=user_id') ? [{ user_id: U }] : []));
  const r = await route(post({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'get_history', arguments: { days: 1 } } }), { ...ENV, userId: '' }, fetchFn);
  expect((await r.json()).result.isError).toBeUndefined();
  expect(calls.slice(1).every((c) => c.url.includes(`user_id=eq.${U}`))).toBe(true);
});

test('REST: every read and write is pinned to the one user, with the server key', async () => {
  const entryRow = { id: 'e1', date: '2026-12-24', meal: 'lunch', food_id: 'f1', name: 'Phở', unit_label: 'tô', qty: 1, add_ons: [], kcal: 420, protein: 26, carb: 55, fat: 10, created_at: '2026-12-24T05:00:00+00:00' };
  const { fetchFn, calls } = fakeRest((c) => (c.method === 'POST' && c.url.includes('/entries') ? [entryRow] : c.method === 'GET' ? [] : undefined));
  const data = restData({ url: ENV.url, key: ENV.key, userId: U, fetch: fetchFn });
  await data.listEntries('2026-12-20', '2026-12-24');
  const e = await data.addEntry({ date: '2026-12-24', meal: 'lunch', foodId: 'f1', name: 'Phở', unitLabel: 'tô', qty: 1, addOns: [], macros: { kcal: 420, protein: 26, carb: 55, fat: 10 } });
  await data.deleteEntry('e1');
  await data.saveWeight({ date: '2026-12-24', kg: 67.4 });

  expect(e).toMatchObject({ id: 'e1', macros: { kcal: 420 }, createdAt: '2026-12-24T05:00:00.000Z' });
  const [list, insert, touch, del, weight] = calls;
  expect(list.url).toBe(`${ENV.url}/rest/v1/entries?select=*&user_id=eq.${U}&date=gte.2026-12-20&date=lte.2026-12-24&order=date,created_at`);
  expect(list.headers).toMatchObject({ apikey: 'service-key', authorization: 'Bearer service-key' });
  expect(insert).toMatchObject({ method: 'POST', body: { user_id: U, name: 'Phở', kcal: 420 } });
  expect(insert.headers.prefer).toBe('return=representation');
  expect(touch).toMatchObject({ method: 'PATCH', url: `${ENV.url}/rest/v1/foods?id=eq.f1&user_id=eq.${U}`, body: { last_eaten_at: '2026-12-24T05:00:00.000Z' } });
  expect(del).toMatchObject({ method: 'DELETE', url: `${ENV.url}/rest/v1/entries?id=eq.e1&user_id=eq.${U}` });
  expect(weight).toMatchObject({ method: 'POST', url: `${ENV.url}/rest/v1/weights?on_conflict=user_id,date`, body: { user_id: U, date: '2026-12-24', kg: 67.4 } });
  expect(weight.headers.prefer).toBe('resolution=merge-duplicates');
});

test('REST: new-style secret keys go only in the apikey header', async () => {
  const { fetchFn, calls } = fakeRest(() => []);
  await restData({ url: ENV.url, key: 'sb_secret_abc', userId: U, fetch: fetchFn }).listFoods();
  expect(calls[0].headers.apikey).toBe('sb_secret_abc');
  expect(calls[0].headers.authorization).toBeUndefined();
});

test('REST: a database error becomes a readable message for Claude', async () => {
  const fetchFn = (async () => new Response(JSON.stringify({ message: 'permission denied' }), { status: 401 })) as unknown as typeof fetch;
  const r = await route(post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_history', arguments: {} } }), ENV, fetchFn);
  const body = await r.json();
  expect(body.result.isError).toBe(true);
  expect(body.result.content[0].text).toMatch(/permission denied/);
});
