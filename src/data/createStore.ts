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

/** Bỏ khoảng trắng, xuống dòng và dấu ngoặc kép thường dính vào khi dán biến trên Vercel. */
const clean = (v: string | undefined) => v?.trim().replace(/^["']+|["']+$/g, '').trim() || undefined;

/** Lấy phần gốc https://xxxx.supabase.co, kể cả khi dán kèm /rest/v1/. Trả null nếu không phải link https. */
function projectOrigin(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.origin : null;
  } catch {
    return null;
  }
}

/** Kiểm tra 2 biến môi trường; trả về câu báo lỗi, hoặc null nếu ổn. */
export function checkConfig(rawUrl: string | undefined, rawKey: string | undefined): string | null {
  const url = clean(rawUrl);
  const key = clean(rawKey);
  if (!url) return 'Thiếu biến VITE_SUPABASE_URL trong Vercel (Settings → Environment Variables).';
  const origin = projectOrigin(url);
  if (!origin) return `VITE_SUPABASE_URL phải có dạng https://xxxx.supabase.co (đang là "${url}").`;
  if (/(^|\.)supabase\.com$/.test(new URL(origin).hostname))
    return `VITE_SUPABASE_URL đang là link trang quản lý Supabase ("${url}"). Cần Project URL dạng https://xxxx.supabase.co, lấy ở Project Settings → Data API.`;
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
  return { store: new SupabaseStore(projectOrigin(clean(url)!)!, clean(key)!) };
}
