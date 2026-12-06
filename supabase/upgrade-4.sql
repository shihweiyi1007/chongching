-- 第四版：交通可以選「飛機」，時間照登記的航班。在 Supabase 的 SQL Editor 整份貼上執行一次，重複執行也沒關係。
alter table transports add column if not exists flight_id uuid references flights(id) on delete cascade;
alter table transports drop constraint if exists transports_mode_check;
alter table transports add constraint transports_mode_check check (mode in ('train', 'bus', 'car', 'walk', 'bike', 'plane'));
notify pgrst, 'reload schema';
