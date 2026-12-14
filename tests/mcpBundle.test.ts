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
