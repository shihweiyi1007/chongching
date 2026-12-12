-- 第七版：行程照片（選填）。在 Supabase 的 SQL Editor 整份貼上執行一次，重複執行也沒關係。
alter table itinerary_items add column if not exists photo_url text not null default '';
alter table itinerary_items add column if not exists photo_credit text not null default ''; -- 作者／授權，自己上傳的是空的
notify pgrst, 'reload schema';
