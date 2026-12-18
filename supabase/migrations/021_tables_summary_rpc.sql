-- =============================================================================
-- Migration 021: RPC de agregação e índice para paginação/filtros em /mesas
-- =============================================================================

begin;

create index if not exists idx_poker_tables_club_closed_at
  on public.poker_tables (club_id, closed_at desc)
  where status = 'encerrada';

create or replace function public.get_tables_summary(
  p_club_id uuid default null,
  p_modalidade text default null,
  p_start_at timestamptz default null,
  p_end_at timestamptz default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_club_id uuid;
  v_modalidade text := nullif(btrim(coalesce(p_modalidade, '')), '');
  v_result jsonb;
begin
  v_club_id := case
    when public.is_super_admin() then coalesce(p_club_id, public.current_user_club_id())
    else public.current_user_club_id()
  end;

  with closed_tables as (
    select
      modalidade,
      rake_gerado,
      coalesce(closed_at, opened_at) as ref_at
    from public.poker_tables
    where club_id = v_club_id
      and status = 'encerrada'
  ),
  all_agg as (
    select
      count(*)::bigint as total_closed_count,
      round(coalesce(sum(rake_gerado), 0), 2) as total_historic_rake,
      coalesce(
        (
          select jsonb_agg(m order by m)
          from (
            select distinct modalidade as m
            from closed_tables
            where modalidade is not null and btrim(modalidade) <> ''
          ) mods
        ),
        '[]'::jsonb
      ) as modalities
    from closed_tables
  ),
  filtered_agg as (
    select
      count(*)::bigint as filtered_closed_count,
      round(coalesce(sum(rake_gerado), 0), 2) as filtered_rake_total
    from closed_tables
    where (v_modalidade is null or modalidade = v_modalidade)
      and (p_start_at is null or ref_at >= p_start_at)
      and (p_end_at is null or ref_at <= p_end_at)
  )
  select jsonb_build_object(
    'total_closed_count', all_agg.total_closed_count,
    'total_historic_rake', all_agg.total_historic_rake,
    'filtered_closed_count', filtered_agg.filtered_closed_count,
    'filtered_rake_total', filtered_agg.filtered_rake_total,
    'modalities', all_agg.modalities
  )
  into v_result
  from all_agg, filtered_agg;

  return v_result;
end;
$$;

revoke execute on function public.get_tables_summary(uuid, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.get_tables_summary(uuid, text, timestamptz, timestamptz) to authenticated, service_role;

commit;
