-- 第二版：暱稱、類別、每日小標題、出發前花費、航班查詢。
-- 在 Supabase 的 SQL Editor 整份貼上執行一次（先跑過 schema.sql 和 map-links.sql）。重複執行也沒關係。

alter table trips add column if not exists day_titles jsonb not null default '{}'; -- { 日期: 小標題 }

alter table lodgings add column if not exists nickname text not null default '';
alter table lodgings add column if not exists lat double precision;
alter table lodgings add column if not exists lng double precision;

-- 原有的 airport、flight_time 是起飛機場與起飛時間
alter table flights add column if not exists arrive_airport text not null default '';
alter table flights add column if not exists arrive_time time;

alter table itinerary_items add column if not exists nickname text not null default '';
alter table itinerary_items add column if not exists category text not null default 'other';
alter table itinerary_items add column if not exists lodging_id uuid references lodgings(id) on delete set null;

-- 住宿和航班的費用也是一筆花費；刪掉住宿或航班時一起刪
alter table expenses add column if not exists lodging_id uuid references lodgings(id) on delete cascade;
alter table expenses add column if not exists flight_id uuid references flights(id) on delete cascade;
alter table expenses add column if not exists rate_on date; -- 哪一天查的匯率
alter table expenses drop constraint if exists expenses_category_check;
alter table expenses add constraint expenses_category_check
  check (category in ('food', 'shopping', 'transport', 'lodging', 'flight', 'other'));
-- 用航班號碼和日期查起降機場與表定時間。
-- 依序查：TDX（需金鑰）→ 民航局班表（桃園以外的機場）→ 桃園機場今日看板（只能當估計）。
-- 金鑰另外執行，不要寫進公開的檔案：
--   select vault.create_secret('你的 Client Id', 'tdx_id');
--   select vault.create_secret('你的 Client Secret', 'tdx_secret');
create extension if not exists http with schema extensions;

create or replace function public.lookup_flight(flight text, on_date date)
returns table (source text, estimated boolean, dep text, arr text, dep_time text, arr_time text, arr_days int)
language plpgsql security definer set search_path = '' set statement_timeout = '20s' as $$
declare
  code text := upper(regexp_replace(flight, '[\s-]', '', 'g'));
  airline text; num text; padded text; id text; secret text; token text;
  res extensions.http_response;
  ua extensions.http_header[] := array[extensions.http_header('User-Agent', 'flight-lookup/1.0')];
begin
  if code !~ '^([A-Z][A-Z0-9]|[0-9][A-Z])[0-9]{1,4}$' or on_date is null then
    raise exception '航班號碼格式不對，例如 CI156';
  end if;
  airline := left(code, 2);
  num := ltrim(substr(code, 3), '0');
  padded := airline || lpad(num, greatest(3, length(num)), '0');
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '8000');

  select s.decrypted_secret into id from vault.decrypted_secrets s where s.name = 'tdx_id';
  select s.decrypted_secret into secret from vault.decrypted_secrets s where s.name = 'tdx_secret';
  if id is not null and secret is not null then
    begin
      res := extensions.http(('POST', 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token', ua,
        'application/x-www-form-urlencoded',
        'grant_type=client_credentials&client_id=' || extensions.urlencode(id) || '&client_secret=' || extensions.urlencode(secret))::extensions.http_request);
      token := res.content::jsonb ->> 'access_token';
      res := extensions.http(('GET', 'https://tdx.transportdata.tw/api/basic/v2/Air/GeneralSchedule/International?%24format=JSON&%24filter=FlightNumber%20eq%20%27' || padded || '%27',
        ua || extensions.http_header('Authorization', 'Bearer ' || token), null, null)::extensions.http_request);
      if res.status = 200 then
        return query
          select distinct 'TDX', false, j ->> 'DepartureAirportID', j ->> 'ArrivalAirportID',
            left(j ->> 'DepartureTime', 5), left(j ->> 'ArrivalTime', 5),
            coalesce(substring(j ->> 'ArrivalTime' from '\+(\d)')::int, 0)
          from jsonb_array_elements(res.content::jsonb) j
          where on_date between left(j ->> 'ScheduleStartDate', 10)::date and left(j ->> 'ScheduleEndDate', 10)::date
            and (j ->> (array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])[extract(isodow from on_date)::int])::boolean;
        if found then return; end if;
      end if;
    exception when others then null; -- TDX 掛掉就用下面的來源
    end;
  end if;

  begin
    res := extensions.http(('GET', 'https://www.caa.gov.tw/FileAtt.ashx?lang=1&id=16679', ua, null, null)::extensions.http_request);
    return query
      select distinct 'CAA', false, c[4], c[21], left(c[5], 2) || ':' || right(c[5], 2), left(c[22], 2) || ':' || right(c[22], 2),
        (c[22] < c[5])::int
      from (select string_to_array(l, ',') c from regexp_split_to_table(res.content, '\r?\n') l) t
      where padded = any (array[c[2]] || regexp_split_to_array(c[3], '[^A-Z0-9]+'))
        and c[23] ~ '^\d{4}/' and on_date between c[23]::date and c[24]::date
        and strpos(c[25], extract(isodow from on_date)::text) > 0;
    if found then return; end if;
  exception when others then null;
  end;

  res := extensions.http(('GET', 'https://odp.taoyuan-airport.com/dataset/2023081816?format=csv', ua, null, null)::extensions.http_request);
  return query
    select distinct 'TPE', true,
      case when c[2] = 'D' then 'TPE' else c[11] end, case when c[2] = 'D' then c[11] else 'TPE' end,
      case when c[2] = 'D' then left(c[8], 5) end, case when c[2] = 'A' then left(c[8], 5) end, null::int
    from (select string_to_array(trim(l, '"'), '","') c from regexp_split_to_table(res.content, '\r?\n') l) t
    where c[3] = airline and ltrim(trim(c[5]), '0') = num;
end $$;

revoke all on function public.lookup_flight(text, date) from public;
grant execute on function public.lookup_flight(text, date) to anon;
