import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
// @ts-expect-error — script .mjs không có kiểu
import { bundleMcp, OUT } from '../scripts/build-mcp.mjs';

const TOKEN = 'x'.repeat(40);

test('the pasted Supabase file is up to date with src/mcp (run npm run build:mcp)', async () => {
  expect(readFileSync(OUT, 'utf8')).toBe(await bundleMcp());
}, 30_000);

test('the bundled file starts a server that answers Claude', async () => {
  let handler: ((r: Request) => Promise<Response>) | undefined;
  const env: Record<string, string> = { SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', CALO_MCP_TOKEN: TOKEN, CALO_USER_ID: 'u1' };
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] }, serve: (h: typeof handler) => (handler = h) });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')));
  try {
    await import(/* @vite-ignore */ `${OUT}?t=${Date.now()}`);
    expect(handler).toBeDefined();
    const ask = (body: unknown) =>
      handler!(new Request(`https://abc.supabase.co/functions/v1/calo-mcp/${TOKEN}`, { method: 'POST', body: JSON.stringify(body) }));
    const tools = await (await ask({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json();
    expect(tools.result.tools).toHaveLength(7);
    const found = await (await ask({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_foods', arguments: { query: 'bap bo' } } })).json();
    expect(JSON.parse(found.result.content[0].text).results[0].name).toBe('Bắp bò (sống)');
  } finally {
    vi.unstubAllGlobals();
  }
});

test('the Vercel connector file is up to date with src/mcp (run npm run build:mcp)', async () => {
  const { TARGETS } = await import('../scripts/build-mcp.mjs' as string);
  expect(readFileSync(TARGETS.vercel.out, 'utf8')).toBe(await bundleMcp('vercel'));
}, 30_000);

test('the Vercel connector answers on /api/mcp/<token> using Vercel environment variables', async () => {
  const { TARGETS } = await import('../scripts/build-mcp.mjs' as string);
  const saved = { ...process.env };
  Object.assign(process.env, {
    VITE_SUPABASE_URL: ' "https://abc.supabase.co/rest/v1/" ',
    SUPABASE_SERVICE_ROLE_KEY: 'service',
    CALO_MCP_TOKEN: TOKEN,
    CALO_USER_ID: 'u1',
  });
  const seen: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string) => (seen.push(String(u)), new Response('[]'))));
  try {
    const mod = await import(/* @vite-ignore */ `${TARGETS.vercel.out}?t=${Date.now()}`);
    const ask = (token: string, body: unknown) =>
      mod.POST(new Request(`https://calo.vercel.app/api/mcp/${token}`, { method: 'POST', body: JSON.stringify(body) })) as Promise<Response>;
    expect((await ask('sai', { jsonrpc: '2.0', id: 1, method: 'ping' })).status).toBe(404);
    const r = await ask(TOKEN, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_day', arguments: {} } });
    expect((await r.json()).result.isError).toBeUndefined();
    expect(seen[0]).toMatch(/^https:\/\/abc\.supabase\.co\/rest\/v1\/profiles\?/);
    expect((await mod.GET(new Request(`https://calo.vercel.app/api/mcp/${TOKEN}`))).status).toBe(405);
  } finally {
    process.env = saved;
    vi.unstubAllGlobals();
  }
});
