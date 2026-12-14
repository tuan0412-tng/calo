import type { Backup, Checkin, Day, Entry, Food, Measurement, NewEntry, Profile, Weight } from './types';

export interface Session {
  email: string;
}

export type StoreErrorKind = 'auth' | 'offline' | 'server';

/** Lỗi đã dịch sẵn cho người dùng. */
export class StoreError extends Error {
  constructor(
    message: string,
    readonly kind: StoreErrorKind = 'server',
  ) {
    super(message);
    this.name = 'StoreError';
  }
}

/** Mọi thao tác đọc/ghi dữ liệu. Có hai bản: MemoryStore (demo/test) và SupabaseStore (thật). */
export interface Store {
  readonly kind: 'memory' | 'supabase';

  getSession(): Promise<Session | null>;
  onAuthChange(cb: (s: Session | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;

  getProfile(): Promise<Profile | null>;
  saveProfile(p: Profile): Promise<void>;

  listFoods(): Promise<Food[]>;
  /** id rỗng = tạo món mới */
  saveFood(f: Food): Promise<Food>;
  deleteFood(id: string): Promise<void>;
  /** Thêm món khởi tạo nếu kho còn trống; trả về số món đã thêm. */
  seedFoods(): Promise<number>;

  listEntries(from: string, to: string): Promise<Entry[]>;
  /** Ghi món; đồng thời đánh dấu món đó vừa ăn. */
  addEntry(e: NewEntry): Promise<Entry>;
  updateEntry(e: Entry): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  /** Hoàn tác xoá: ghi lại đúng bản ghi cũ (cùng id). */
  restoreEntry(e: Entry): Promise<void>;

  listWeights(): Promise<Weight[]>;
  saveWeight(w: Weight): Promise<void>;
  deleteWeight(date: string): Promise<void>;
  listMeasurements(): Promise<Measurement[]>;
  saveMeasurement(m: Measurement): Promise<void>;
  listDays(): Promise<Day[]>;
  saveDay(d: Day): Promise<void>;
  listCheckins(): Promise<Checkin[]>;
  saveCheckin(c: Checkin): Promise<void>;

  exportAll(): Promise<Backup>;
  /** Thay toàn bộ dữ liệu hiện có bằng bản sao lưu. */
  importAll(b: Backup): Promise<void>;
}

export function newId(): string {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
