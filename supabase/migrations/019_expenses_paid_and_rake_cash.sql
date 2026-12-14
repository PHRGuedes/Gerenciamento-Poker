-- =============================================================================
-- Migration 019: Status paga/a pagar em despesas + agregação no Dashboard
-- =============================================================================

alter table public.expenses
  add column if not exists paga boolean not null default true;

-- Marca a despesa pendente informada pelo gestor ("Hospedagem do Sistema") como ainda não paga
update public.expenses
   set paga = false
 where lower(btrim(descricao)) = 'hospedagem do sistema'
   and club_id = '4eac9731-9731-4097-bfe2-56e3a00a6672';

create or replace function public.get_dashboard_summary(p_club_id uuid default null)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_club_id uuid;
  v_result jsonb;
begin
  v_club_id := case
    when public.is_super_admin() then coalesce(p_club_id, public.current_user_club_id())
    else public.current_user_club_id()
  end;

  with today_ref as (
    select (now() at time zone 'America/Sao_Paulo')::date as today_sp
  ),
  tx_agg as (
    select
      round(coalesce(sum(
        case
          when tipo in ('buyin_pix', 'pagamento_fiado') then greatest(valor, valor_recebido_pix)
          when tipo = 'buyin_fiado' and valor_recebido_pix > 0 then valor_recebido_pix
          else 0::numeric
        end
      ), 0), 2) as entradas_pix,
      round(coalesce(sum(valor_saque_pix) filter (where status_saque = 'pago'), 0), 2) as saques_pagos,
      round(coalesce(sum(valor_saque_pix) filter (where status_saque = 'pendente'), 0), 2) as saques_pendentes,
      count(*) filter (where status_saque = 'pendente') as pending_withdrawals_count,
      round(coalesce(sum(valor) filter (
        where tipo in ('buyin_pix', 'buyin_fiado')
          and (created_at at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
      ), 0), 2) as fichas_enviadas_dia,
      count(*) filter (
        where tipo in ('buyin_pix', 'buyin_fiado')
          and (created_at at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
      ) as envios_dia_count,
      round(coalesce(sum(
        case
          when tipo in ('buyin_pix', 'pagamento_fiado')
               and (created_at at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
            then greatest(valor, valor_recebido_pix)
          when tipo = 'buyin_fiado'
               and valor_recebido_pix > 0
               and (coalesce(pagamento_confirmado_at, created_at) at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
            then valor_recebido_pix
          else 0::numeric
        end
      ), 0), 2) as entradas_pix_dia,
      round(coalesce(sum(valor_saque_pix) filter (
        where status_saque = 'pago'
          and (coalesce(paid_at, created_at) at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
      ), 0), 2) as saques_pagos_dia,
      count(*) filter (
        where (created_at at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
      ) as movimentacoes_dia_count
    from public.transactions
    where club_id = v_club_id
  ),
  tables_agg as (
    select
      round(coalesce(sum(rake_gerado) filter (where status = 'encerrada'), 0), 2) as rake_acumulado,
      round(coalesce(sum(rake_gerado) filter (
        where status = 'encerrada'
          and (coalesce(closed_at, opened_at) at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
      ), 0), 2) as rake_dia
    from public.poker_tables
    where club_id = v_club_id
  ),
  expenses_agg as (
    select
      round(coalesce(sum(valor), 0), 2) as total_despesas,
      round(coalesce(sum(valor) filter (where coalesce(paga, true) = true), 0), 2) as despesas_pagas,
      round(coalesce(sum(valor) filter (where coalesce(paga, true) = false), 0), 2) as despesas_pendentes
    from public.expenses
    where club_id = v_club_id
  ),
  withdrawals_agg as (
    select round(coalesce(sum(valor), 0), 2) as total_retiradas
    from public.partner_withdrawals
    where club_id = v_club_id
  )
  select jsonb_build_object(
    'today_iso', to_char((select today_sp from today_ref), 'YYYY-MM-DD'),
    'entradas_pix', tx_agg.entradas_pix,
    'saques_pagos', tx_agg.saques_pagos,
    'saques_pendentes', tx_agg.saques_pendentes,
    'pending_withdrawals_count', tx_agg.pending_withdrawals_count,
    'rake_acumulado', tables_agg.rake_acumulado,
    'total_despesas', expenses_agg.total_despesas,
    'despesas_pagas', expenses_agg.despesas_pagas,
    'despesas_pendentes', expenses_agg.despesas_pendentes,
    'total_retiradas', withdrawals_agg.total_retiradas,
    'fichas_enviadas_dia', tx_agg.fichas_enviadas_dia,
    'envios_dia_count', tx_agg.envios_dia_count,
    'entradas_pix_dia', tx_agg.entradas_pix_dia,
    'saques_pagos_dia', tx_agg.saques_pagos_dia,
    'rake_dia', tables_agg.rake_dia,
    'movimentacoes_dia_count', tx_agg.movimentacoes_dia_count
  )
  into v_result
  from tx_agg, tables_agg, expenses_agg, withdrawals_agg;

  return v_result;
end;
$$;
