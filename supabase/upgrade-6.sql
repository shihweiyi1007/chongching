-- 第六版：注意事項變成待辦清單，每一項可以打勾。在 Supabase 的 SQL Editor 整份貼上執行一次，重複執行也沒關係。
alter table notes add column if not exists done boolean not null default false;
notify pgrst, 'reload schema';
