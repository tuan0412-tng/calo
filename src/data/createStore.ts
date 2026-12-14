import { MemoryStore } from './memoryStore';
import { SupabaseStore } from './supabaseStore';
import type { Store } from './store';

function jwtRole(key: string): string | null {
  const parts = key.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
    return (JSON.parse(json) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

/** Kiểm tra 2 biến môi trường; trả về câu báo lỗi, hoặc null nếu ổn. */
export function checkConfig(url: string | undefined, key: string | undefined): string | null {
  if (!url) return 'Thiếu biến VITE_SUPABASE_URL trong Vercel (Settings → Environment Variables).';
  if (!/^https:\/\/[^\s/]+\/?$/.test(url.trim()))
    return `VITE_SUPABASE_URL phải có dạng https://xxxx.supabase.co (đang là "${url}").`;
  if (!key) return 'Thiếu biến VITE_SUPABASE_ANON_KEY trong Vercel (Settings → Environment Variables).';
  if (key.startsWith('sb_secret_') || jwtRole(key) === 'service_role')
    return 'VITE_SUPABASE_ANON_KEY đang là khoá bí mật (secret / service_role). Hãy đổi sang khoá anon / publishable, rồi tạo khoá bí mật mới trong Supabase vì khoá cũ đã lộ.';
  return null;
}

export type StoreChoice = { store: Store; error?: undefined } | { store?: undefined; error: string };

/** Bản demo nếu VITE_DEMO=1, không thì Supabase theo biến môi trường. */
export function createStore(env: ImportMetaEnv = import.meta.env): StoreChoice {
  if (env.VITE_DEMO === '1') return { store: MemoryStore.demo() };
  const url = env.VITE_SUPABASE_URL as string | undefined;
  const key = env.VITE_SUPABASE_ANON_KEY as string | undefined;
  const error = checkConfig(url, key);
  if (error) return { error };
  return { store: new SupabaseStore(url!.trim().replace(/\/$/, ''), key!.trim()) };
}
