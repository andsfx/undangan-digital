-- 20261223000000_read_rpcs
-- Dua RPC baca untuk mengurangi round-trip dashboard:
--   * get_invitation_view_stats: menggantikan 8 query COUNT terpisah di
--     Ringkasan (total + 7 hari WIB) dalam satu pemanggilan.
--   * get_vendor_cities: daftar kota unik vendor untuk filter halaman Vendor
--     tanpa menarik seluruh baris vendor (didukung index parsial city).

create index if not exists vendors_city_idx
  on public.vendors (city) where deleted_at is null and city is not null;

create or replace function public.get_invitation_view_stats(p_invitation uuid)
returns table (
  total_views bigint,
  recent_views bigint,
  daily_counts jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Tanggal hari ini menurut WIB (UTC+7), dihitung dari jam UTC agar tidak
  -- bergantung pada pengaturan timezone sesi database.
  v_today date := ((now() at time zone 'UTC') + interval '7 hours')::date;
  v_week_start timestamptz :=
    ((v_today - 6)::timestamp - interval '7 hours') at time zone 'UTC';
begin
  if not public.is_member(p_invitation) then
    raise exception 'Akses ditolak.' using errcode = '42501';
  end if;

  return query
  with daily as (
    select
      ((viewed_at at time zone 'UTC') + interval '7 hours')::date as day,
      count(*)::bigint as jumlah
    from public.invitation_views
    where invitation_id = p_invitation
      and viewed_at >= v_week_start
    group by 1
  ),
  days as (
    select (v_today - s.offset_days) as day
    from generate_series(0, 6) as s(offset_days)
  )
  select
    (
      select count(*)::bigint
      from public.invitation_views
      where invitation_id = p_invitation
    ),
    (
      select coalesce(sum(daily.jumlah), 0)::bigint
      from daily
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'day', to_char(d.day, 'YYYY-MM-DD'),
            'count', coalesce(daily.jumlah, 0)
          )
          order by d.day
        )
        from days d
        left join daily on daily.day = d.day
      ),
      '[]'::jsonb
    );
end;
$$;

create or replace function public.get_vendor_cities()
returns table (city text)
language sql
stable
set search_path = ''
as $$
  select distinct v.city
  from public.vendors v
  where v.deleted_at is null
    and v.city is not null
    and btrim(v.city) <> ''
  order by v.city;
$$;

revoke all on function public.get_invitation_view_stats(uuid) from public;
revoke all on function public.get_invitation_view_stats(uuid) from anon;
grant execute on function public.get_invitation_view_stats(uuid) to authenticated, service_role;

revoke all on function public.get_vendor_cities() from public;
revoke all on function public.get_vendor_cities() from anon;
grant execute on function public.get_vendor_cities() to authenticated, service_role;
