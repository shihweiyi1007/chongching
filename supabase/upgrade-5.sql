-- 第五版：行程的官方網站；航班的機場代碼、航廈、航空公司和其他資訊。在 Supabase 的 SQL Editor 整份貼上執行一次，重複執行也沒關係。
alter table itinerary_items add column if not exists website text not null default '';
alter table flights add column if not exists dep_code text not null default '';
alter table flights add column if not exists arr_code text not null default '';
alter table flights add column if not exists dep_terminal text not null default '';
alter table flights add column if not exists arr_terminal text not null default '';
alter table flights add column if not exists airline text not null default '';
alter table flights add column if not exists extras text not null default ''; -- 一行一項，例如「座位 12C」「託運 20kg」
notify pgrst, 'reload schema';
