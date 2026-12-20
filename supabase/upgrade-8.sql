-- 第八版：交通可以寫 Tip、放多張照片（時刻表、路線圖）；每天各自的「想去清單」。
-- 在 Supabase 的 SQL Editor 整份貼上執行一次，重複執行也沒關係。
alter table transports add column if not exists tip text not null default '';
alter table transports add column if not exists photos text[] not null default '{}';

create table if not exists wishes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips (id) on delete cascade,
  day_date date not null,
  kind text not null default 'sight' check (kind in ('sight', 'food', 'shopping')),
  name text not null,
  map_provider text not null default 'google' check (map_provider in ('google', 'amap', 'naver')),
  lat double precision,
  lng double precision,
  intro text not null default '',
  item_id uuid references itinerary_items (id) on delete set null -- 排進行程後指向那筆行程，行程刪掉就變回沒排
);
create index if not exists wishes_trip on wishes (trip_id);

alter table wishes enable row level security;
drop policy if exists "open access" on wishes;
create policy "open access" on wishes for all to anon using (true) with check (true);
grant select, insert, update, delete on wishes to anon;

notify pgrst, 'reload schema';
