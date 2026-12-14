-- =====================================================================
-- Calo app: tạo toàn bộ database. Chạy MỘT lần trong Supabase → SQL Editor.
-- Chạy lại cũng không hỏng gì (dùng "if not exists" / "or replace").
-- Mỗi bảng đều bật Row Level Security: chỉ chủ dữ liệu (đã đăng nhập) đọc/ghi được.
-- =====================================================================

-- Hồ sơ & mục tiêu
create table if not exists public.profiles (
  user_id        uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  sex            text not null default 'male' check (sex in ('male','female')),
  birth_year     int  not null,
  height_cm      numeric(5,1) not null,
  goal_kg        numeric(5,1) not null,
  activity       numeric(5,3) not null default 1.465,
  rate           text not null default 'medium' check (rate in ('slow','medium','fast')),
  target_kcal    int  not null check (target_kcal >= 1500),
  target_protein int  not null,
  target_carb    int  not null,
  target_fat     int  not null,
  tdee           int  not null,
  checkin_weekday int not null default 1 check (checkin_weekday between 0 and 6),
  reminders      text[] not null default array['13:00','20:30'],
  goal_waist_cm  numeric(5,1),
  start_date     date not null default current_date,
  updated_at     timestamptz not null default now()
);

-- Kho món (units/add_ons/components lưu dạng JSON)
create table if not exists public.foods (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name          text not null,
  aliases       text[] not null default '{}',
  units         jsonb not null default '[]',
  add_ons       jsonb not null default '[]',
  trust         text not null default 'custom' check (trust in ('weighed','reference','custom')),
  is_combo      boolean not null default false,
  components    jsonb not null default '[]',
  favorite      boolean not null default false,
  last_eaten_at timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists foods_user_idx on public.foods(user_id);

-- Nhật ký ăn: lưu bản chụp số tại lúc ghi, sửa món sau này không đổi lịch sử
create table if not exists public.entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  meal        text not null check (meal in ('lunch','dinner','extra')),
  food_id     uuid references public.foods(id) on delete set null,
  name        text not null,
  unit_label  text not null default '',
  qty         numeric(6,2) not null default 1 check (qty > 0),
  add_ons     text[] not null default '{}',
  kcal        numeric(7,1) not null check (kcal >= 0),
  protein     numeric(6,1) not null default 0,
  carb        numeric(6,1) not null default 0,
  fat         numeric(6,1) not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists entries_user_date_idx on public.entries(user_id, date);

-- Cân nặng mỗi sáng
create table if not exists public.weights (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date    date not null,
  kg      numeric(5,2) not null check (kg between 30 and 250),
  primary key (user_id, date)
);

-- Số đo cơ thể
create table if not exists public.measurements (
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date     date not null,
  waist_cm numeric(5,1),
  neck_cm  numeric(5,1),
  primary key (user_id, date)
);

-- Trạng thái từng ngày: có tập, log đủ, chế độ
create table if not exists public.days (
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date     date not null,
  trained  boolean not null default false,
  complete boolean not null default false,
  mode     text not null default 'normal' check (mode in ('normal','break','drinking')),
  primary key (user_id, date)
);

-- Check-in tuần
create table if not exists public.checkins (
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_start    date not null,
  avg_kcal      int not null,
  avg_protein   int not null,
  days_complete int not null,
  trend_start   numeric(5,2) not null,
  trend_end     numeric(5,2) not null,
  tdee          int not null,
  proposed_kcal int not null,
  status        text not null default 'pending' check (status in ('pending','accepted','kept')),
  primary key (user_id, week_start)
);

-- Row Level Security: mỗi người chỉ thấy dữ liệu của mình
do $$
declare t text;
begin
  foreach t in array array['profiles','foods','entries','weights','measurements','days','checkins'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated
                    using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Món khởi tạo: app gọi hàm này 1 lần sau khi bạn đăng nhập lần đầu.
-- Số là số tham khảo, cần tự hiệu chỉnh dần. Nếu đã có món thì không làm gì.
create or replace function public.seed_foods() returns int
language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then
    raise exception 'Cần đăng nhập để thêm món khởi tạo';
  end if;
  if exists (select 1 from public.foods where user_id = auth.uid()) then
    return 0;
  end if;
  insert into public.foods (name, aliases, units, add_ons, trust, is_combo) values
    ('Cơm tấm sườn trứng', array['com tam suon', 'com tam']::text[], '[{"id": "u1", "label": "1 dĩa", "grams": null, "macros": {"kcal": 780, "protein": 38, "carb": 92, "fat": 30}, "mine": false}]'::jsonb, '[{"label": "+ mỡ hành", "macros": {"kcal": 45, "protein": 0, "carb": 0, "fat": 5}}, {"label": "+ thêm cơm", "macros": {"kcal": 130, "protein": 3, "carb": 28, "fat": 0}}, {"label": "+ chả trứng", "macros": {"kcal": 120, "protein": 7, "carb": 2, "fat": 9}}]'::jsonb, 'reference', false),
    ('Cơm tấm bì chả', array['com tam bi cha']::text[], '[{"id": "u1", "label": "1 dĩa", "grams": null, "macros": {"kcal": 600, "protein": 22, "carb": 80, "fat": 20}, "mine": false}]'::jsonb, '[{"label": "+ mỡ hành", "macros": {"kcal": 45, "protein": 0, "carb": 0, "fat": 5}}, {"label": "+ thêm cơm", "macros": {"kcal": 130, "protein": 3, "carb": 28, "fat": 0}}]'::jsonb, 'reference', false),
    ('Phở bò tái', array['pho tai', 'pho bo']::text[], '[{"id": "u1", "label": "tô vừa", "grams": 520, "macros": {"kcal": 420, "protein": 26, "carb": 55, "fat": 10}, "mine": false}, {"id": "u2", "label": "tô nhỏ", "grams": 380, "macros": {"kcal": 330, "protein": 20, "carb": 43, "fat": 8}, "mine": false}, {"id": "u3", "label": "tô lớn", "grams": 650, "macros": {"kcal": 540, "protein": 33, "carb": 72, "fat": 13}, "mine": false}]'::jsonb, '[{"label": "+ nước béo", "macros": {"kcal": 60, "protein": 0, "carb": 0, "fat": 7}}, {"label": "+ thêm bánh", "macros": {"kcal": 110, "protein": 2, "carb": 25, "fat": 0}}, {"label": "+ 2 trứng luộc", "macros": {"kcal": 150, "protein": 12, "carb": 1, "fat": 10}}]'::jsonb, 'reference', false),
    ('Phở bò chín', array['pho chin', 'pho bo']::text[], '[{"id": "u1", "label": "tô lớn", "grams": 650, "macros": {"kcal": 520, "protein": 30, "carb": 70, "fat": 13}, "mine": false}, {"id": "u2", "label": "tô vừa", "grams": 520, "macros": {"kcal": 410, "protein": 24, "carb": 55, "fat": 10}, "mine": false}]'::jsonb, '[{"label": "+ nước béo", "macros": {"kcal": 60, "protein": 0, "carb": 0, "fat": 7}}, {"label": "+ thêm bánh", "macros": {"kcal": 110, "protein": 2, "carb": 25, "fat": 0}}]'::jsonb, 'reference', false),
    ('Phở gà', array['pho ga']::text[], '[{"id": "u1", "label": "tô vừa", "grams": 520, "macros": {"kcal": 380, "protein": 25, "carb": 52, "fat": 8}, "mine": false}]'::jsonb, '[{"label": "+ thêm bánh", "macros": {"kcal": 110, "protein": 2, "carb": 25, "fat": 0}}]'::jsonb, 'reference', false),
    ('Cơm trắng', array['com']::text[], '[{"id": "u1", "label": "1 chén (100 g)", "grams": 100, "macros": {"kcal": 130, "protein": 3, "carb": 28, "fat": 0}, "mine": false}, {"id": "u2", "label": "1 dĩa (200 g)", "grams": 200, "macros": {"kcal": 260, "protein": 5, "carb": 57, "fat": 1}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Bún bò Huế', array['bun bo']::text[], '[{"id": "u1", "label": "1 tô", "grams": null, "macros": {"kcal": 510, "protein": 28, "carb": 60, "fat": 17}, "mine": false}]'::jsonb, '[{"label": "+ chả cua", "macros": {"kcal": 80, "protein": 5, "carb": 2, "fat": 6}}]'::jsonb, 'reference', false),
    ('Bún thịt nướng', array['bun thit nuong']::text[], '[{"id": "u1", "label": "1 tô", "grams": null, "macros": {"kcal": 500, "protein": 22, "carb": 65, "fat": 17}, "mine": false}]'::jsonb, '[{"label": "+ chả giò", "macros": {"kcal": 110, "protein": 3, "carb": 9, "fat": 7}}]'::jsonb, 'reference', false),
    ('Bún chả', array['bun cha']::text[], '[{"id": "u1", "label": "1 phần", "grams": null, "macros": {"kcal": 550, "protein": 25, "carb": 60, "fat": 22}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Hủ tiếu', array['hu tieu']::text[], '[{"id": "u1", "label": "1 tô", "grams": null, "macros": {"kcal": 420, "protein": 20, "carb": 60, "fat": 10}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Mì Quảng', array['mi quang']::text[], '[{"id": "u1", "label": "1 tô", "grams": null, "macros": {"kcal": 500, "protein": 25, "carb": 60, "fat": 16}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Bánh cuốn', array['banh cuon']::text[], '[{"id": "u1", "label": "1 dĩa", "grams": null, "macros": {"kcal": 380, "protein": 14, "carb": 55, "fat": 11}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Bánh mì chả lụa', array['banh mi']::text[], '[{"id": "u1", "label": "1 ổ", "grams": null, "macros": {"kcal": 400, "protein": 15, "carb": 55, "fat": 13}, "mine": false}]'::jsonb, '[{"label": "+ trứng ốp", "macros": {"kcal": 90, "protein": 6, "carb": 0, "fat": 7}}]'::jsonb, 'reference', false),
    ('Cơm gà xé + canh', array['com ga']::text[], '[{"id": "u1", "label": "1 phần", "grams": null, "macros": {"kcal": 650, "protein": 42, "carb": 80, "fat": 17}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Trà sữa trân châu', array['tra sua']::text[], '[{"id": "u1", "label": "ly M, 50% đường", "grams": null, "macros": {"kcal": 380, "protein": 4, "carb": 65, "fat": 12}, "mine": false}, {"id": "u2", "label": "ly L, 100% đường, full topping", "grams": null, "macros": {"kcal": 750, "protein": 6, "carb": 130, "fat": 22}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Cà phê sữa đá', array['ca phe sua', 'cafe sua', 'cf sua']::text[], '[{"id": "u1", "label": "1 ly", "grams": null, "macros": {"kcal": 150, "protein": 3, "carb": 25, "fat": 4}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Cà phê đen đá', array['ca phe den', 'cafe den']::text[], '[{"id": "u1", "label": "1 ly có đường", "grams": null, "macros": {"kcal": 50, "protein": 0, "carb": 12, "fat": 0}, "mine": false}, {"id": "u2", "label": "1 ly không đường", "grams": null, "macros": {"kcal": 5, "protein": 0, "carb": 1, "fat": 0}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Bia', array['beer', 'bia lon']::text[], '[{"id": "u1", "label": "1 lon 330 ml", "grams": 330, "macros": {"kcal": 145, "protein": 1, "carb": 13, "fat": 0}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Trứng gà luộc', array['trung', 'trung luoc']::text[], '[{"id": "u1", "label": "1 quả", "grams": 50, "macros": {"kcal": 75, "protein": 6, "carb": 1, "fat": 5}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Ức gà áp chảo', array['uc ga', 'chicken breast']::text[], '[{"id": "u1", "label": "100 g", "grams": 100, "macros": {"kcal": 165, "protein": 31, "carb": 0, "fat": 4}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Cá ngừ hộp', array['ca ngu']::text[], '[{"id": "u1", "label": "1 hộp (cái ~100 g)", "grams": 100, "macros": {"kcal": 130, "protein": 25, "carb": 0, "fat": 3}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Whey protein', array['whey']::text[], '[{"id": "u1", "label": "1 muỗng (30 g)", "grams": 30, "macros": {"kcal": 120, "protein": 24, "carb": 3, "fat": 2}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Sữa tươi không đường', array['sua tuoi']::text[], '[{"id": "u1", "label": "1 hộp 180 ml", "grams": 180, "macros": {"kcal": 115, "protein": 6, "carb": 9, "fat": 6}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Dầu ăn', array['dau an', 'mo']::text[], '[{"id": "u1", "label": "1 muỗng canh", "grams": 14, "macros": {"kcal": 120, "protein": 0, "carb": 0, "fat": 14}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', false),
    ('Cơm VP thường ngày', array['com van phong']::text[], '[{"id": "u1", "label": "cơm 1,5 chén + gà kho + rau luộc", "grams": null, "macros": {"kcal": 640, "protein": 36, "carb": 80, "fat": 18}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', true),
    ('Sáng protein', array['bua sang']::text[], '[{"id": "u1", "label": "3 trứng + sữa tươi", "grams": null, "macros": {"kcal": 340, "protein": 25, "carb": 10, "fat": 21}, "mine": false}]'::jsonb, '[]'::jsonb, 'reference', true);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.seed_foods() from public, anon;
grant execute on function public.seed_foods() to authenticated;
