-- KJ 旅遊日記：在 Supabase 的 SQL Editor 整份貼上執行一次。
-- 網站不設密碼，所以 anon 角色可以讀寫所有資料表。

create table if not exists trips (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  location text not null,
  lat double precision,
  lng double precision,
  currency text not null default 'TWD',
  start_date date not null,
  end_date date not null,
  check (end_date >= start_date)
);

-- 一趟旅行的多個地點：[{ name, lat, lng, from, to }]
alter table trips add column if not exists places jsonb not null default '[]';

create table if not exists itinerary_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  day_date date not null,
  start_time time not null,
  place_name text not null,
  map_provider text not null default 'google' check (map_provider in ('google', 'amap', 'naver')),
  lat double precision, -- 一律存 WGS-84
  lng double precision,
  stay_minutes int not null default 60 check (stay_minutes >= 0),
  description text not null default '',
  tip text not null default '',
  rating int check (rating between 1 and 5)
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  spend_date date not null,
  name text not null,
  amount numeric not null check (amount >= 0),
  currency text not null,
  rate_to_twd numeric not null,
  amount_twd numeric not null,
  category text not null check (category in ('food', 'shopping', 'transport', 'other'))
);

create table if not exists shopping_categories (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  kind text not null
);

create table if not exists shopping_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  category_id uuid not null references shopping_categories(id) on delete cascade,
  name text not null,
  where_to_buy text not null default '',
  image_path text,
  done boolean not null default false
);

create table if not exists lodgings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  name text not null,
  address text not null default '',
  phone text not null default '',
  map_provider text not null default 'google' check (map_provider in ('google', 'amap', 'naver'))
);

create table if not exists flights (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  direction text not null check (direction in ('outbound', 'return')),
  flight_no text not null default '',
  flight_date date,
  flight_time time,
  airport text not null default '',
  map_provider text not null default 'google' check (map_provider in ('google', 'amap', 'naver')),
  unique (trip_id, direction)
);

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  content text not null
);

create table if not exists settings (
  key text primary key,
  value text not null
);

do $$
declare t text;
begin
  foreach t in array array['trips', 'itinerary_items', 'expenses', 'shopping_categories',
                           'shopping_items', 'lodgings', 'flights', 'notes', 'settings']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "open access" on %I', t);
    execute format('create policy "open access" on %I for all to anon using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on %I to anon', t);
  end loop;
end $$;

-- Shopping 圖片：只收圖片，單張上限 5MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shopping-images', 'shopping-images', true, 5242880, array['image/*'])
on conflict (id) do nothing;

drop policy if exists "shopping images" on storage.objects;
create policy "shopping images" on storage.objects for all to anon
  using (bucket_id = 'shopping-images') with check (bucket_id = 'shopping-images');
