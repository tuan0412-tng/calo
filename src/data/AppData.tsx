import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { addDays, localDateKey } from '../lib/format';
import { copyMeal as copyMealOp } from './ops';
import { StoreError, type Session, type Store } from './store';
import type { Backup, Checkin, Day, Entry, Food, Meal, Measurement, NewEntry, Profile, Weight } from './types';

/** Số ngày nhật ký ăn được tải sẵn khi mở app (đủ cho check-in và bảng theo tuần). */
export const ENTRY_WINDOW_DAYS = 120;

export interface AppData {
  profile: Profile | null;
  foods: Food[];
  entries: Entry[];
  weights: Weight[];
  measurements: Measurement[];
  days: Day[];
  checkins: Checkin[];
}

export type Phase = 'loading' | 'signedOut' | 'error' | 'ready';
export type SyncState = 'idle' | 'saving' | 'synced' | 'error';

export interface Actions {
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  reload(): Promise<void>;
  saveProfile(p: Profile): Promise<void>;
  addEntry(e: NewEntry): Promise<Entry>;
  updateEntry(e: Entry): Promise<void>;
  /** Xoá và trả về bản ghi đã xoá (để hoàn tác) */
  deleteEntry(id: string): Promise<Entry | undefined>;
  restoreEntry(e: Entry): Promise<void>;
  copyMeal(from: string, meal: Meal | 'all', to: string): Promise<Entry[]>;
  saveFood(f: Food): Promise<Food>;
  deleteFood(id: string): Promise<void>;
  seedFoods(): Promise<number>;
  saveWeight(w: Weight): Promise<void>;
  deleteWeight(date: string): Promise<void>;
  saveMeasurement(m: Measurement): Promise<void>;
  saveDay(patch: Partial<Day> & { date: string }): Promise<void>;
  saveCheckin(c: Checkin): Promise<void>;
  exportAll(): Promise<Backup>;
  importAll(b: Backup): Promise<void>;
}

export interface AppValue extends AppData {
  phase: Phase;
  email: string | null;
  loadError: string | null;
  today: string;
  now: () => Date;
  sync: { state: SyncState; at: number | null };
  online: boolean;
  storeKind: Store['kind'];
  actions: Actions;
}

const EMPTY: AppData = { profile: null, foods: [], entries: [], weights: [], measurements: [], days: [], checkins: [] };
const Ctx = createContext<AppValue | null>(null);

const errorOf = (e: unknown) =>
  e instanceof StoreError ? e : new StoreError(e instanceof Error ? e.message : 'Có lỗi không rõ, hãy thử lại.');
const entryOrder = (a: Entry, b: Entry) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date));
function upsertBy<T>(list: T[], item: T, key: (x: T) => string): T[] {
  return [...list.filter((x) => key(x) !== key(item)), item].sort((a, b) => key(a).localeCompare(key(b)));
}

export function AppDataProvider({ store, now, children }: { store: Store; now: () => Date; children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [email, setEmail] = useState<string | null>(null);
  const [data, setData] = useState<AppData>(EMPTY);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sync, setSync] = useState<AppValue['sync']>({ state: 'idle', at: null });
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const inflight = useRef<Promise<void> | null>(null);
  const sessionEmail = useRef<string | null | undefined>(undefined);
  const dataRef = useRef(data);
  dataRef.current = data;

  const load = useCallback((): Promise<void> => {
    if (inflight.current) return inflight.current;
    const p = (async () => {
      setLoadError(null);
      try {
        const from = addDays(localDateKey(now()), -ENTRY_WINDOW_DAYS);
        const [profile, foods, entries, weights, measurements, days, checkins] = await Promise.all([
          store.getProfile(),
          store.listFoods(),
          store.listEntries(from, '9999-12-31'),
          store.listWeights(),
          store.listMeasurements(),
          store.listDays(),
          store.listCheckins(),
        ]);
        setData({ profile, foods, entries, weights, measurements, days, checkins });
        setSync({ state: 'synced', at: Date.now() });
        setPhase('ready');
      } catch (e) {
        setLoadError(errorOf(e).message);
        setPhase('error');
      } finally {
        inflight.current = null;
      }
    })();
    inflight.current = p;
    return p;
  }, [store, now]);

  useEffect(() => {
    let alive = true;
    const onSession = (s: Session | null) => {
      if (!alive) return;
      const mail = s?.email ?? null;
      if (mail === sessionEmail.current) return; // ví dụ: Supabase làm mới token, không cần tải lại
      sessionEmail.current = mail;
      setEmail(mail);
      if (s) {
        setPhase('loading');
        void load();
      } else {
        setData(EMPTY);
        setPhase('signedOut');
      }
    };
    const off = store.onAuthChange(onSession);
    store.getSession().then(onSession, () => onSession(null));
    return () => {
      alive = false;
      off();
    };
  }, [store, load]);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  /** Mọi thao tác ghi đi qua đây: cập nhật trạng thái đồng bộ, lỗi được ném lại cho màn hình giữ nguyên form. */
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setSync((s) => ({ ...s, state: 'saving' }));
    try {
      const r = await fn();
      setSync({ state: 'synced', at: Date.now() });
      return r;
    } catch (e) {
      setSync((s) => ({ ...s, state: 'error' }));
      throw errorOf(e);
    }
  }, []);

  const actions = useMemo<Actions>(
    () => ({
      signIn: async (mail, password) => {
        try {
          await store.signIn(mail, password);
        } catch (e) {
          throw errorOf(e);
        }
      },
      signOut: async () => {
        await store.signOut();
        sessionEmail.current = null;
        setEmail(null);
        setData(EMPTY);
        setPhase('signedOut');
      },
      reload: () => {
        setPhase('loading');
        return load();
      },
      saveProfile: (p) =>
        run(async () => {
          await store.saveProfile(p);
          setData((d) => ({ ...d, profile: p }));
        }),
      addEntry: (n) =>
        run(async () => {
          const e = await store.addEntry(n);
          setData((d) => ({
            ...d,
            entries: [...d.entries, e].sort(entryOrder),
            foods: d.foods.map((f) => (f.id === e.foodId ? { ...f, lastEatenAt: e.createdAt } : f)),
          }));
          return e;
        }),
      updateEntry: (e) =>
        run(async () => {
          await store.updateEntry(e);
          setData((d) => ({ ...d, entries: d.entries.map((x) => (x.id === e.id ? e : x)) }));
        }),
      deleteEntry: (id) =>
        run(async () => {
          const removed = dataRef.current.entries.find((e) => e.id === id);
          await store.deleteEntry(id);
          setData((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) }));
          return removed;
        }),
      restoreEntry: (e) =>
        run(async () => {
          await store.restoreEntry(e);
          setData((d) => ({ ...d, entries: [...d.entries.filter((x) => x.id !== e.id), e].sort(entryOrder) }));
        }),
      copyMeal: (from, meal, to) =>
        run(async () => {
          const copied = await copyMealOp(store, from, meal, to);
          setData((d) => ({ ...d, entries: [...d.entries, ...copied].sort(entryOrder) }));
          return copied;
        }),
      saveFood: (f) =>
        run(async () => {
          const saved = await store.saveFood(f);
          setData((d) => ({
            ...d,
            foods: d.foods.some((x) => x.id === saved.id) ? d.foods.map((x) => (x.id === saved.id ? saved : x)) : [...d.foods, saved],
          }));
          return saved;
        }),
      deleteFood: (id) =>
        run(async () => {
          await store.deleteFood(id);
          setData((d) => ({
            ...d,
            foods: d.foods.filter((f) => f.id !== id),
            entries: d.entries.map((e) => (e.foodId === id ? { ...e, foodId: null } : e)),
          }));
        }),
      seedFoods: () =>
        run(async () => {
          const n = await store.seedFoods();
          const foods = await store.listFoods();
          setData((d) => ({ ...d, foods }));
          return n;
        }),
      saveWeight: (w) =>
        run(async () => {
          await store.saveWeight(w);
          setData((d) => ({ ...d, weights: upsertBy(d.weights, w, (x) => x.date) }));
        }),
      deleteWeight: (date) =>
        run(async () => {
          await store.deleteWeight(date);
          setData((d) => ({ ...d, weights: d.weights.filter((w) => w.date !== date) }));
        }),
      saveMeasurement: (m) =>
        run(async () => {
          await store.saveMeasurement(m);
          setData((d) => ({ ...d, measurements: upsertBy(d.measurements, m, (x) => x.date) }));
        }),
      saveDay: (patch) =>
        run(async () => {
          const base = dataRef.current.days.find((d) => d.date === patch.date) ?? {
            date: patch.date,
            trained: false,
            complete: false,
            mode: 'normal' as const,
          };
          const day: Day = { ...base, ...patch };
          await store.saveDay(day);
          setData((d) => ({ ...d, days: upsertBy(d.days, day, (x) => x.date) }));
        }),
      saveCheckin: (c) =>
        run(async () => {
          await store.saveCheckin(c);
          setData((d) => ({ ...d, checkins: upsertBy(d.checkins, c, (x) => x.weekStart) }));
        }),
      exportAll: async () => {
        try {
          return await store.exportAll();
        } catch (e) {
          throw errorOf(e);
        }
      },
      importAll: (b) =>
        run(async () => {
          await store.importAll(b);
          await load();
        }),
    }),
    [store, load, run],
  );

  const value = useMemo<AppValue>(
    () => ({
      ...data,
      phase,
      email,
      loadError,
      today: localDateKey(now()),
      now,
      sync,
      online,
      storeKind: store.kind,
      actions,
    }),
    [data, phase, email, loadError, now, sync, online, store.kind, actions],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp phải nằm trong AppDataProvider');
  return v;
}
