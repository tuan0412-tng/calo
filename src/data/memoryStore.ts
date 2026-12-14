import { newId, StoreError, type Session, type Store } from './store';
import { seedFoodList } from './seedFoods';
import { buildDemo } from './demoData';
import { localDateKey } from '../lib/format';
import type { Backup, Checkin, Day, Entry, Food, Measurement, NewEntry, Profile, Weight } from './types';

type Data = Omit<Backup, 'version' | 'exportedAt'>;

export interface MemoryStoreOptions {
  now?: () => Date;
  /** Nếu có: chỉ mật khẩu này đăng nhập được */
  password?: string;
  session?: Session | null;
  data?: Data;
}

const dataOf = ({ profile, foods, entries, weights, measurements, days, checkins }: Backup): Data => ({
  profile, foods, entries, weights, measurements, days, checkins,
});
const empty = (): Data => ({ profile: null, foods: [], entries: [], weights: [], measurements: [], days: [], checkins: [] });
const clone = <T>(x: T): T => structuredClone(x);
const byKey = <T>(key: (x: T) => string) => (a: T, b: T) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

/** Lưu trong bộ nhớ: dùng cho bản demo (VITE_DEMO=1) và cho test. */
export class MemoryStore implements Store {
  readonly kind = 'memory' as const;
  private session: Session | null;
  private listeners = new Set<(s: Session | null) => void>();
  private db: Data;
  private now: () => Date;
  private password?: string;

  constructor(opts: MemoryStoreOptions = {}) {
    this.now = opts.now ?? (() => new Date());
    this.password = opts.password;
    this.session = opts.session ?? null;
    this.db = opts.data ? clone(opts.data) : empty();
  }

  /** Bản demo: đã đăng nhập, có 3 tuần dữ liệu mẫu. */
  static demo(now: () => Date = () => new Date()): MemoryStore {
    return new MemoryStore({ now, session: { email: 'demo@calo.app' }, data: dataOf(buildDemo(localDateKey(now()))) });
  }

  private stamp(): string {
    return this.now().toISOString();
  }

  private need(): void {
    if (!this.session) throw new StoreError('Cần đăng nhập trước', 'auth');
  }

  private emit(): void {
    for (const cb of this.listeners) cb(this.session ? { ...this.session } : null);
  }

  async getSession() {
    return this.session ? { ...this.session } : null;
  }

  onAuthChange(cb: (s: Session | null) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  async signIn(email: string, password: string) {
    if (this.password !== undefined && password !== this.password) throw new StoreError('Sai email hoặc mật khẩu', 'auth');
    this.session = { email };
    this.emit();
  }

  async signOut() {
    this.session = null;
    this.emit();
  }

  async getProfile() {
    this.need();
    return clone(this.db.profile);
  }

  async saveProfile(p: Profile) {
    this.need();
    this.db.profile = clone(p);
  }

  async listFoods() {
    this.need();
    return clone(this.db.foods);
  }

  async saveFood(f: Food) {
    this.need();
    const food = clone({ ...f, id: f.id || newId() });
    const i = this.db.foods.findIndex((x) => x.id === food.id);
    if (i >= 0) this.db.foods[i] = food;
    else this.db.foods.push(food);
    return clone(food);
  }

  async deleteFood(id: string) {
    this.need();
    this.db.foods = this.db.foods.filter((f) => f.id !== id);
    for (const e of this.db.entries) if (e.foodId === id) e.foodId = null;
  }

  async seedFoods() {
    this.need();
    if (this.db.foods.length > 0) return 0;
    this.db.foods = seedFoodList().map((f) => ({ ...f, id: newId() }));
    return this.db.foods.length;
  }

  async listEntries(from: string, to: string) {
    this.need();
    return clone(
      this.db.entries
        .filter((e) => e.date >= from && e.date <= to)
        .sort((a, b) => byKey<Entry>((e) => e.date)(a, b) || byKey<Entry>((e) => e.createdAt)(a, b)),
    );
  }

  async addEntry(e: NewEntry) {
    this.need();
    const entry: Entry = { ...clone(e), id: newId(), createdAt: this.stamp() };
    this.db.entries.push(entry);
    const food = this.db.foods.find((f) => f.id === e.foodId);
    if (food) food.lastEatenAt = entry.createdAt;
    return clone(entry);
  }

  async updateEntry(e: Entry) {
    this.need();
    const i = this.db.entries.findIndex((x) => x.id === e.id);
    if (i < 0) throw new StoreError('Không tìm thấy món đã ghi');
    this.db.entries[i] = clone(e);
  }

  async deleteEntry(id: string) {
    this.need();
    this.db.entries = this.db.entries.filter((e) => e.id !== id);
  }

  async restoreEntry(e: Entry) {
    this.need();
    if (!this.db.entries.some((x) => x.id === e.id)) this.db.entries.push(clone(e));
  }

  private upsert<T>(list: T[], item: T, key: (x: T) => string): T[] {
    const next = list.filter((x) => key(x) !== key(item));
    next.push(clone(item));
    return next.sort(byKey(key));
  }

  async listWeights() {
    this.need();
    return clone(this.db.weights);
  }

  async saveWeight(w: Weight) {
    this.need();
    this.db.weights = this.upsert(this.db.weights, w, (x) => x.date);
  }

  async deleteWeight(date: string) {
    this.need();
    this.db.weights = this.db.weights.filter((w) => w.date !== date);
  }

  async listMeasurements() {
    this.need();
    return clone(this.db.measurements);
  }

  async saveMeasurement(m: Measurement) {
    this.need();
    this.db.measurements = this.upsert(this.db.measurements, m, (x) => x.date);
  }

  async listDays() {
    this.need();
    return clone(this.db.days);
  }

  async saveDay(d: Day) {
    this.need();
    this.db.days = this.upsert(this.db.days, d, (x) => x.date);
  }

  async listCheckins() {
    this.need();
    return clone(this.db.checkins);
  }

  async saveCheckin(c: Checkin) {
    this.need();
    this.db.checkins = this.upsert(this.db.checkins, c, (x) => x.weekStart);
  }

  async exportAll(): Promise<Backup> {
    this.need();
    return { version: 1, exportedAt: this.stamp(), ...clone(this.db) };
  }

  async importAll(b: Backup) {
    this.need();
    this.db = { ...empty(), ...dataOf(clone(b)) };
  }
}
