import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isUuid, newId, StoreError, type Session, type Store } from './store';
import { SEED_FOODS } from './seedFoods';
import * as R from './supabaseRows';
import type { Backup, Checkin, Day, Entry, Food, Measurement, NewEntry, Profile, Weight } from './types';

type Row = Record<string, unknown>;
type Result<T> = { data: T | null; error: unknown };
const PAGE = 1000;

/** Lưu thật trên Supabase. Mọi bảng có Row Level Security: chỉ đọc/ghi được dữ liệu của chính mình. */
export class SupabaseStore implements Store {
  readonly kind = 'supabase' as const;
  private sb: SupabaseClient;

  constructor(url: string, key: string) {
    this.sb = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }

  private async run<T>(p: PromiseLike<Result<T>>): Promise<T> {
    let r: Result<T>;
    try {
      r = await p;
    } catch (e) {
      throw R.toStoreError(e);
    }
    if (r.error) throw R.toStoreError(r.error);
    return r.data as T;
  }

  /** Đọc hết theo trang (PostgREST trả tối đa 1000 dòng mỗi lần). */
  private async all(build: (from: number, to: number) => PromiseLike<Result<Row[]>>): Promise<Row[]> {
    const out: Row[] = [];
    for (let from = 0; ; from += PAGE) {
      const page = (await this.run(build(from, from + PAGE - 1))) ?? [];
      out.push(...page);
      if (page.length < PAGE) return out;
    }
  }

  private async uid(): Promise<string> {
    const { data } = await this.sb.auth.getSession();
    if (!data.session) throw new StoreError('Cần đăng nhập trước', 'auth');
    return data.session.user.id;
  }

  async getSession(): Promise<Session | null> {
    const { data } = await this.sb.auth.getSession();
    return data.session ? { email: data.session.user.email ?? '' } : null;
  }

  onAuthChange(cb: (s: Session | null) => void) {
    const { data } = this.sb.auth.onAuthStateChange((_event, session) => {
      cb(session ? { email: session.user.email ?? '' } : null);
    });
    return () => data.subscription.unsubscribe();
  }

  async signIn(email: string, password: string) {
    let error: unknown;
    try {
      ({ error } = await this.sb.auth.signInWithPassword({ email: email.trim(), password }));
    } catch (e) {
      error = e;
    }
    if (error) throw R.toStoreError(error);
  }

  async signOut() {
    await this.sb.auth.signOut();
  }

  async getProfile(): Promise<Profile | null> {
    const row = await this.run<Row | null>(this.sb.from('profiles').select('*').maybeSingle());
    return row ? R.rowToProfile(row) : null;
  }

  async saveProfile(p: Profile) {
    const user_id = await this.uid();
    await this.run(this.sb.from('profiles').upsert({ user_id, ...R.profileToRow(p), updated_at: new Date().toISOString() }, { onConflict: 'user_id' }));
  }

  async listFoods(): Promise<Food[]> {
    const rows = await this.all((a, b) => this.sb.from('foods').select('*').order('created_at').order('id').range(a, b));
    return rows.map(R.rowToFood);
  }

  async saveFood(f: Food): Promise<Food> {
    const row = R.foodToRow(f);
    const saved = f.id
      ? await this.run<Row>(this.sb.from('foods').update(row).eq('id', f.id).select().single())
      : await this.run<Row>(this.sb.from('foods').insert(row).select().single());
    return R.rowToFood(saved);
  }

  async deleteFood(id: string) {
    await this.run(this.sb.from('foods').delete().eq('id', id));
  }

  async seedFoods(): Promise<number> {
    const r = await this.sb.rpc('seed_foods');
    if (!r.error) return Number(r.data ?? 0);
    // Hàm seed_foods chưa có (chưa chạy đủ setup.sql): tự thêm từ danh sách trong app
    if (!/seed_foods|PGRST202|could not find/i.test(`${(r.error as { code?: string }).code} ${r.error.message}`)) throw R.toStoreError(r.error);
    const existing = await this.run<Row[]>(this.sb.from('foods').select('id').limit(1));
    if (existing.length > 0) return 0;
    const rows = SEED_FOODS.map((s) => ({
      name: s.name, aliases: s.aliases, units: s.units, add_ons: s.addOns, is_combo: s.isCombo, trust: 'reference',
    }));
    await this.run(this.sb.from('foods').insert(rows));
    return rows.length;
  }

  async listEntries(from: string, to: string): Promise<Entry[]> {
    const rows = await this.all((a, b) =>
      this.sb.from('entries').select('*').gte('date', from).lte('date', to).order('date').order('created_at').range(a, b),
    );
    return rows.map(R.rowToEntry);
  }

  async addEntry(e: NewEntry): Promise<Entry> {
    const row = R.entryToRow({ ...e, id: '', createdAt: '' });
    const entry = R.rowToEntry(await this.run<Row>(this.sb.from('entries').insert(row).select().single()));
    if (entry.foodId) {
      // Đánh dấu món vừa ăn; lỗi ở bước phụ này không làm mất món đã ghi
      await this.sb.from('foods').update({ last_eaten_at: entry.createdAt }).eq('id', entry.foodId);
    }
    return entry;
  }

  async updateEntry(e: Entry) {
    const row = R.entryToRow({ ...e, id: '', createdAt: '' });
    await this.run(this.sb.from('entries').update(row).eq('id', e.id));
  }

  async deleteEntry(id: string) {
    await this.run(this.sb.from('entries').delete().eq('id', id));
  }

  async restoreEntry(e: Entry) {
    await this.run(this.sb.from('entries').upsert(R.entryToRow(e), { onConflict: 'id' }));
  }

  async listWeights(): Promise<Weight[]> {
    return (await this.all((a, b) => this.sb.from('weights').select('date, kg').order('date').range(a, b))).map(R.rowToWeight);
  }

  async saveWeight(w: Weight) {
    const user_id = await this.uid();
    await this.run(this.sb.from('weights').upsert({ user_id, ...R.weightToRow(w) }, { onConflict: 'user_id,date' }));
  }

  async deleteWeight(date: string) {
    await this.run(this.sb.from('weights').delete().eq('date', date));
  }

  async listMeasurements(): Promise<Measurement[]> {
    return (await this.all((a, b) => this.sb.from('measurements').select('*').order('date').range(a, b))).map(R.rowToMeasurement);
  }

  async saveMeasurement(m: Measurement) {
    const user_id = await this.uid();
    await this.run(this.sb.from('measurements').upsert({ user_id, ...R.measurementToRow(m) }, { onConflict: 'user_id,date' }));
  }

  async listDays(): Promise<Day[]> {
    return (await this.all((a, b) => this.sb.from('days').select('*').order('date').range(a, b))).map(R.rowToDay);
  }

  async saveDay(d: Day) {
    const user_id = await this.uid();
    await this.run(this.sb.from('days').upsert({ user_id, ...R.dayToRow(d) }, { onConflict: 'user_id,date' }));
  }

  async listCheckins(): Promise<Checkin[]> {
    return (await this.all((a, b) => this.sb.from('checkins').select('*').order('week_start').range(a, b))).map(R.rowToCheckin);
  }

  async saveCheckin(c: Checkin) {
    const user_id = await this.uid();
    await this.run(this.sb.from('checkins').upsert({ user_id, ...R.checkinToRow(c) }, { onConflict: 'user_id,week_start' }));
  }

  async exportAll(): Promise<Backup> {
    const [profile, foods, entries, weights, measurements, days, checkins] = await Promise.all([
      this.getProfile(),
      this.listFoods(),
      this.listEntries('0001-01-01', '9999-12-31'),
      this.listWeights(),
      this.listMeasurements(),
      this.listDays(),
      this.listCheckins(),
    ]);
    return { version: 1, exportedAt: new Date().toISOString(), profile, foods, entries, weights, measurements, days, checkins };
  }

  async importAll(b: Backup) {
    const user_id = await this.uid();
    // Xoá dữ liệu cũ (RLS giới hạn trong dữ liệu của chính bạn), rồi ghi bản sao lưu
    await this.run(this.sb.from('entries').delete().not('id', 'is', null));
    await this.run(this.sb.from('foods').delete().not('id', 'is', null));
    for (const t of ['weights', 'measurements', 'days'] as const) await this.run(this.sb.from(t).delete().not('date', 'is', null));
    await this.run(this.sb.from('checkins').delete().not('week_start', 'is', null));
    await this.run(this.sb.from('profiles').delete().not('user_id', 'is', null));

    const ids = new Map<string, string>();
    const fix = (id: string) => (isUuid(id) ? id : (ids.get(id) ?? ids.set(id, newId()).get(id)!));
    const insert = async (table: string, rows: Row[]) => {
      for (let i = 0; i < rows.length; i += 500) await this.run(this.sb.from(table).insert(rows.slice(i, i + 500)));
    };
    if (b.profile) await this.run(this.sb.from('profiles').insert({ user_id, ...R.profileToRow(b.profile) }));
    await insert('foods', b.foods.map((f) => ({ user_id, ...R.foodToRow({ ...f, id: fix(f.id) }) })));
    await insert('entries', b.entries.map((e) => ({ user_id, ...R.entryToRow({ ...e, id: fix(e.id), foodId: e.foodId ? fix(e.foodId) : null }) })));
    await insert('weights', b.weights.map((w) => ({ user_id, ...R.weightToRow(w) })));
    await insert('measurements', b.measurements.map((m) => ({ user_id, ...R.measurementToRow(m) })));
    await insert('days', b.days.map((d) => ({ user_id, ...R.dayToRow(d) })));
    await insert('checkins', b.checkins.map((c) => ({ user_id, ...R.checkinToRow(c) })));
  }
}
