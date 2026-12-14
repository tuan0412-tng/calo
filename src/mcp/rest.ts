/**
 * Nguồn dữ liệu cho connector, chạy trong Supabase Edge Function: gọi thẳng REST API (PostgREST)
 * bằng khoá máy chủ, và mọi câu đọc/ghi đều khoá vào đúng một user_id.
 * Khoá máy chủ chỉ nằm trong biến môi trường của Edge Function, không bao giờ ra ngoài.
 */
import * as R from '../data/supabaseRows';
import type { Entry, Food, NewEntry, Profile, Weight } from '../data/types';
import type { McpData } from './server';

type Row = Record<string, unknown>;

export function restData({ url, key, userId, fetch: fetchFn = fetch }: { url: string; key: string; userId: string; fetch?: typeof fetch }): McpData {
  const base = `${url.replace(/\/+$/, '')}/rest/v1/`;
  const me = `user_id=eq.${encodeURIComponent(userId)}`;
  const auth: Record<string, string> = key.startsWith('sb_') ? { apikey: key } : { apikey: key, authorization: `Bearer ${key}` };

  async function req<T = Row[]>(method: string, path: string, body?: unknown, prefer?: string): Promise<T> {
    const res = await fetchFn(base + path, {
      method,
      headers: { ...auth, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(prefer ? { prefer } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!res.ok) throw new Error(String((json as { message?: unknown } | null)?.message ?? `HTTP ${res.status}`));
    return json as T;
  }

  return {
    async getProfile(): Promise<Profile | null> {
      const [row] = await req('GET', `profiles?select=*&${me}`);
      return row ? R.rowToProfile(row) : null;
    },
    async listFoods(): Promise<Food[]> {
      return (await req('GET', `foods?select=*&${me}&order=created_at,id`)).map(R.rowToFood);
    },
    async saveFood(f: Food): Promise<Food> {
      const [row] = await req('POST', 'foods', { ...R.foodToRow({ ...f, id: '' }), user_id: userId }, 'return=representation');
      return R.rowToFood(row);
    },
    async listEntries(from: string, to: string): Promise<Entry[]> {
      return (await req('GET', `entries?select=*&${me}&date=gte.${from}&date=lte.${to}&order=date,created_at`)).map(R.rowToEntry);
    },
    async addEntry(e: NewEntry): Promise<Entry> {
      const row = { ...R.entryToRow({ ...e, id: '', createdAt: '' }), user_id: userId };
      const [saved] = await req('POST', 'entries', row, 'return=representation');
      const entry = R.rowToEntry(saved);
      if (entry.foodId) {
        // Đánh dấu món vừa ăn; lỗi ở bước phụ này không làm mất món đã ghi
        await req('PATCH', `foods?id=eq.${encodeURIComponent(entry.foodId)}&${me}`, { last_eaten_at: entry.createdAt }).catch(() => undefined);
      }
      return entry;
    },
    async deleteEntry(id: string) {
      await req('DELETE', `entries?id=eq.${encodeURIComponent(id)}&${me}`);
    },
    async listWeights(): Promise<Weight[]> {
      return (await req('GET', `weights?select=date,kg&${me}&order=date`)).map(R.rowToWeight);
    },
    async saveWeight(w: Weight) {
      await req('POST', 'weights?on_conflict=user_id,date', { user_id: userId, ...R.weightToRow(w) }, 'resolution=merge-duplicates');
    },
    async listDays() {
      return (await req('GET', `days?select=*&${me}&order=date`)).map(R.rowToDay);
    },
  };
}

/** Tài khoản duy nhất trong app (khi chưa đặt CALO_USER_ID) */
export async function onlyUserId({ url, key, fetch: fetchFn = fetch }: { url: string; key: string; fetch?: typeof fetch }): Promise<string> {
  const auth: Record<string, string> = key.startsWith('sb_') ? { apikey: key } : { apikey: key, authorization: `Bearer ${key}` };
  const res = await fetchFn(`${url.replace(/\/+$/, '')}/rest/v1/profiles?select=user_id&limit=2`, { headers: auth });
  const rows = res.ok ? ((await res.json()) as { user_id: string }[]) : [];
  if (rows.length !== 1) {
    throw new Error(
      rows.length ? 'Có nhiều tài khoản: đặt secret CALO_USER_ID (Authentication → Users → copy User UID).' : 'Chưa có hồ sơ nào: hãy đăng nhập app và làm bước thiết lập trước.',
    );
  }
  return rows[0].user_id;
}
