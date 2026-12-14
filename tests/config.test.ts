import { checkConfig } from '../src/data/createStore';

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
