-- 讓網站讀得懂手機分享的地圖短網址（Google、高德、Naver）。
-- 在 Supabase 的 SQL Editor 整份貼上執行一次。只接受下列網域，也只回傳轉址後的網址。
create extension if not exists http with schema extensions;

create or replace function public.resolve_map_link(link text) returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  if link !~ '^https://(maps\.app\.goo\.gl|goo\.gl/maps|surl\.amap\.com|naver\.me)/[A-Za-z0-9_/-]+(\?\S*)?$' then
    raise exception '不支援的地圖網址';
  end if;
  return (
    select coalesce(array_agg(h.value), '{}')
    from extensions.http(('HEAD', link, array[extensions.http_header('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')], null, null)::extensions.http_request) r,
         unnest(r.headers) h
    where lower(h.field) = 'location'
  );
end $$;

revoke all on function public.resolve_map_link(text) from public;
grant execute on function public.resolve_map_link(text) to anon;
