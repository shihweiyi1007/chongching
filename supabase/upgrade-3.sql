-- 第三版：兩個行程之間的交通。在 Supabase 的 SQL Editor 整份貼上執行一次，重複執行也沒關係。
create table if not exists transports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  trip_id uuid not null references trips(id) on delete cascade,
  from_item uuid not null unique references itinerary_items(id) on delete cascade,
  to_item uuid not null references itinerary_items(id) on delete cascade,
  mode text not null check (mode in ('train', 'bus', 'car', 'walk', 'bike')),
  minutes int not null check (minutes >= 0),
  auto boolean not null default true -- false 表示分鐘數是自己填的
);

alter table transports enable row level security;
drop policy if exists "open access" on transports;
create policy "open access" on transports for all to anon using (true) with check (true);
grant select, insert, update, delete on transports to anon;
