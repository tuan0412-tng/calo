/**
 * Cổng HTTP của connector (MCP "Streamable HTTP", không giữ phiên): Claude gửi JSON-RPC bằng POST,
 * ta trả JSON. Địa chỉ chứa một mã bí mật dài: sai mã là 404, như thể không có gì ở đó.
 */
import { createMcp } from './server';
import { onlyUserId, restData } from './rest';

export interface EdgeEnv {
  url: string;
  key: string;
  /** Mã bí mật trong địa chỉ connector (secret CALO_MCP_TOKEN), tối thiểu 24 ký tự */
  token: string;
  /** Không bắt buộc nếu app chỉ có một tài khoản */
  userId?: string;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function sameSecret(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function route(req: Request, env: EdgeEnv, fetchFn: typeof fetch = fetch): Promise<Response> {
  if (!env.token || env.token.length < 24 || !env.url || !env.key) {
    return new Response('Connector chưa cấu hình: cần CALO_MCP_TOKEN (ít nhất 24 ký tự) và SUPABASE_SERVICE_ROLE_KEY trong biến môi trường (Vercel → Settings → Environment Variables).', { status: 500 });
  }
  const last = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
  if (!sameSecret(last, env.token)) return new Response('Not found', { status: 404 });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  let handle: ReturnType<typeof createMcp>;
  try {
    const userId = env.userId || (await onlyUserId({ url: env.url, key: env.key, fetch: fetchFn }));
    handle = createMcp({ data: restData({ url: env.url, key: env.key, userId, fetch: fetchFn }), now: () => new Date() });
  } catch (e) {
    return json({ jsonrpc: '2.0', id: (body as { id?: unknown })?.id ?? null, error: { code: -32603, message: e instanceof Error ? e.message : String(e) } });
  }

  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter((x) => x !== null);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const out = await handle(body);
  return out ? json(out) : new Response(null, { status: 202 });
}
