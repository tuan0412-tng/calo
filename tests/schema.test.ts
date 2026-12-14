// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { SEED_FOODS } from '../src/data/seedFoods';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const SQL = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
const TABLES = ['profiles', 'foods', 'entries', 'weights', 'measurements', 'days', 'checkins'];

let db: PGlite;

/** Chạy truy vấn với vai trò "authenticated" như Supabase, đăng nhập là uid. */
async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`set role authenticated; select set_config('test.uid', '${uid ?? ''}', false);`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec('reset role');
  }
}

beforeAll(async () => {
  db = new PGlite();
  // Phần Supabase có sẵn: schema auth, hàm auth.uid(), các role anon/authenticated
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${A}'), ('${B}');
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create role anon; create role authenticated;
    grant usage on schema public, auth to anon, authenticated;
    grant select on auth.users to authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(SQL);
}, 60_000);

afterAll(async () => db?.close());

test('setup.sql can be run a second time without errors', async () => {
  await expect(db.exec(SQL)).resolves.toBeDefined();
});

test('seed_foods adds the starter foods once, for the logged-in user only', async () => {
  expect(await as(A, 'select public.seed_foods() as n')).toEqual([{ n: SEED_FOODS.length }]);
  expect(await as(A, 'select public.seed_foods() as n')).toEqual([{ n: 0 }]);
  expect(await as(A, 'select count(*)::int as c from foods')).toEqual([{ c: SEED_FOODS.length }]);
  await expect(as(null, 'select public.seed_foods()')).rejects.toThrow(/đăng nhập/);
});

test('seed foods in SQL match src/data/seedFoods.ts exactly', async () => {
  const rows = await as<{ name: string; aliases: string[]; units: unknown; add_ons: unknown; is_combo: boolean; trust: string }>(
    A,
    'select name, aliases, units, add_ons, is_combo, trust from foods',
  );
  const byName = new Map(rows.map((r) => [r.name, r]));
  expect([...byName.keys()].sort()).toEqual(SEED_FOODS.map((s) => s.name).sort());
  for (const s of SEED_FOODS) {
    const r = byName.get(s.name)!;
    expect({ name: r.name, aliases: r.aliases, units: r.units, addOns: r.add_ons, isCombo: r.is_combo }).toEqual(s);
    expect(r.trust).toBe('reference');
  }
});

test("row level security: B can neither read nor write A's rows", async () => {
  await as(A, `insert into profiles (birth_year, height_cm, goal_kg, target_kcal, target_protein, target_carb, target_fat, tdee)
               values (2004, 164, 60, 1800, 130, 195, 55, 2300)`);
  await as(A, `insert into entries (date, meal, name, kcal, protein) values ('2026-12-24', 'lunch', 'Cơm tấm', 780, 38)`);
  await as(A, `insert into weights (date, kg) values ('2026-12-24', 67.4)`);
  await as(A, `insert into measurements (date, waist_cm, neck_cm) values ('2026-12-24', 89, 37)`);
  await as(A, `insert into days (date, trained, complete) values ('2026-12-24', true, true)`);
  await as(A, `insert into checkins (week_start, avg_kcal, avg_protein, days_complete, trend_start, trend_end, tdee, proposed_kcal)
               values ('2027-01-04', 1850, 112, 14, 67.2, 66.6, 2180, 1700)`);
  for (const t of TABLES) {
    expect(await as(A, `select count(*)::int as c from ${t}`)).not.toEqual([{ c: 0 }]);
    expect(await as(B, `select count(*)::int as c from ${t}`)).toEqual([{ c: 0 }]);
  }
  await expect(
    as(B, `insert into entries (user_id, date, meal, name, kcal) values ('${A}', '2026-12-24', 'lunch', 'x', 1)`),
  ).rejects.toThrow(/row-level security/);
  await as(B, `update entries set kcal = 1`);
  await as(B, `delete from weights`);
  expect(await as(A, 'select kcal::int as kcal from entries')).toEqual([{ kcal: 780 }]);
  expect(await as(A, 'select count(*)::int as c from weights')).toEqual([{ c: 1 }]);
});

test('anonymous visitors cannot read anything', async () => {
  await db.exec(`set role anon`);
  try {
    await expect(db.query('select * from entries')).rejects.toThrow(/permission denied/);
  } finally {
    await db.exec('reset role');
  }
});

test('targets below 1.500 kcal are refused by the database', async () => {
  await expect(
    as(B, `insert into profiles (birth_year, height_cm, goal_kg, target_kcal, target_protein, target_carb, target_fat, tdee)
           values (2004, 164, 60, 1400, 130, 195, 55, 2300)`),
  ).rejects.toThrow(/check constraint/);
});

test('deleting a food keeps the entries logged from it', async () => {
  const [food] = await as<{ id: string }>(A, `select id from foods where name = 'Phở bò tái'`);
  await as(A, `insert into entries (date, meal, food_id, name, kcal, protein) values ('2026-12-25', 'dinner', $1, 'Phở bò tái', 570, 38)`, [food.id]);
  await as(A, `delete from foods where id = $1`, [food.id]);
  expect(await as(A, `select food_id, kcal::int as kcal from entries where date = '2026-12-25'`)).toEqual([{ food_id: null, kcal: 570 }]);
});
