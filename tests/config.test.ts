import { readFileSync } from 'node:fs';
import { checkConfig, createStore } from '../src/data/createStore';

// JWT giả có role trong phần giữa (không ký thật)
const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role, iss: 'supabase' })).replace(/=+$/, '')}.sig`;

test('accepts a project URL with a publishable or anon key', () => {
  expect(checkConfig('https://abcd.supabase.co', 'sb_publishable_123')).toBeNull();
  expect(checkConfig('https://abcd.supabase.co/', jwt('anon'))).toBeNull();
});

test('explains what is wrong with the Vercel variables', () => {
  expect(checkConfig(undefined, 'sb_publishable_1')).toMatch(/VITE_SUPABASE_URL/);
  expect(checkConfig('abcd.supabase.co', 'sb_publishable_1')).toMatch(/https:\/\//);
  expect(checkConfig('https://abcd.supabase.co', '')).toMatch(/VITE_SUPABASE_ANON_KEY/);
});

test('refuses secret keys in the browser', () => {
  expect(checkConfig('https://abcd.supabase.co', 'sb_secret_abc')).toMatch(/bí mật/);
  expect(checkConfig('https://abcd.supabase.co', jwt('service_role'))).toMatch(/bí mật/);
});

test('Vercel builds with Vite and serves dist/, whatever the project settings guessed', async () => {

  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
  expect(vercel).toMatchObject({ framework: 'vite', buildCommand: 'npm run build', outputDirectory: 'dist' });
});

test('the app fallback leaves the connector and /.well-known alone', () => {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const spa = new RegExp(`^${vercel.rewrites[0].source}$`);
  expect(spa.test('/library/abc')).toBe(true);
  expect(spa.test('/')).toBe(true);
  // Claude dò /.well-known để xem có cần đăng nhập không: phải là 404 thật, không phải trang app
  expect(spa.test('/.well-known/oauth-protected-resource/api/mcp/abc')).toBe(false);
  expect(spa.test('/.well-known/oauth-authorization-server')).toBe(false);
  expect(spa.test('/api/mcp/abc')).toBe(false);
  // service worker cũng không được trả trang app cho các địa chỉ này
  expect(readFileSync('vite.config.ts', 'utf8')).toContain(String.raw`navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//]`);
});

const env = (url: string, key: string) => ({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key }) as unknown as ImportMetaEnv;

test('common copy-paste slips in the Vercel variables still work', () => {
  for (const url of ['"https://abcd.supabase.co"', ' https://abcd.supabase.co ', 'https://abcd.supabase.co/rest/v1/', 'https://abcd.supabase.co/rest/v1']) {
    expect(createStore(env(url, '"sb_publishable_123"\n')).error).toBeUndefined();
  }
});

test('the dashboard link instead of the Project URL is explained', () => {
  expect(createStore(env('https://supabase.com/dashboard/project/abcd', 'sb_publishable_1')).error).toMatch(/Project URL/);
});
