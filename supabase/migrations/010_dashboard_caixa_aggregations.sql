-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 010: Agregações server-side no PostgreSQL para Caixa e Dashboard
-- Evita perda de precisão após 300 registros e elimina download completo de tabelas
-- =============================================================================

create index if not exists idx_transactions_created_at_desc
  on public.transactions (created_at desc);

create index if not exists idx_transactions_status_pagamento
  on public.transactions (status_pagamento)
  where status_pagamento = 'pendente';

create index if not exists idx_poker_tables_status_closed_at
  on public.poker_tables (status, closed_at desc);

-- -----------------------------------------------------------------------------
-- 1. Agregação exata do módulo Caixa e Fichas (/movimentacoes)
-- -----------------------------------------------------------------------------
create or replace function public.get_caixa_summary()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'pending_cards_count',
      count(*) filter (
        where tipo = 'buyin_fiado' and status_pagamento = 'pendente'
      ),
    'total_unpaid_amount',
      round(coalesce(sum(greatest(0::numeric, valor - valor_pago_ou_abatido)) filter (
        where tipo = 'buyin_fiado' and status_pagamento = 'pendente'
      ), 0), 2),
    'pending_withdrawals_count',
      count(*) filter (where status_saque = 'pendente'),
    'total_pending_withdrawals',
      round(coalesce(sum(valor_saque_pix) filter (where status_saque = 'pendente'), 0), 2),
    'total_pix_received',
      round(coalesce(sum(
        case
          when tipo in ('buyin_pix', 'pagamento_fiado') then greatest(valor, valor_recebido_pix)
          when tipo = 'buyin_fiado' and valor_recebido_pix > 0 then valor_recebido_pix
          else 0::numeric
        end
      ), 0), 2),
    'total_pix_paid_withdrawals',
      round(coalesce(sum(valor_saque_pix) filter (where status_saque = 'pago'), 0), 2)
  )
  from public.transactions;
$$;

grant execute on function public.get_caixa_summary() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Agregação executiva completa do Dashboard (/dashboard)
-- Calcula totais históricos + indicadores do dia atual no fuso America/Sao_Paulo
-- -----------------------------------------------------------------------------
create or replace function public.get_dashboard_summary()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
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
  ),
  tables_agg as (
    select
      round(coalesce(sum(rake_gerado) filter (where status = 'encerrada'), 0), 2) as rake_acumulado,
      round(coalesce(sum(rake_gerado) filter (
        where status = 'encerrada'
          and (coalesce(closed_at, opened_at) at time zone 'America/Sao_Paulo')::date = (select today_sp from today_ref)
      ), 0), 2) as rake_dia
    from public.poker_tables
  ),
  expenses_agg as (
    select round(coalesce(sum(valor), 0), 2) as total_despesas
    from public.expenses
  ),
  withdrawals_agg as (
    select round(coalesce(sum(valor), 0), 2) as total_retiradas
    from public.partner_withdrawals
  )
  select jsonb_build_object(
    'today_iso', to_char((select today_sp from today_ref), 'YYYY-MM-DD'),
    'entradas_pix', tx_agg.entradas_pix,
    'saques_pagos', tx_agg.saques_pagos,
    'saques_pendentes', tx_agg.saques_pendentes,
    'pending_withdrawals_count', tx_agg.pending_withdrawals_count,
    'rake_acumulado', tables_agg.rake_acumulado,
    'total_despesas', expenses_agg.total_despesas,
    'total_retiradas', withdrawals_agg.total_retiradas,
    'fichas_enviadas_dia', tx_agg.fichas_enviadas_dia,
    'envios_dia_count', tx_agg.envios_dia_count,
    'entradas_pix_dia', tx_agg.entradas_pix_dia,
    'saques_pagos_dia', tx_agg.saques_pagos_dia,
    'rake_dia', tables_agg.rake_dia,
    'movimentacoes_dia_count', tx_agg.movimentacoes_dia_count
  )
  from tx_agg, tables_agg, expenses_agg, withdrawals_agg;
$$;

grant execute on function public.get_dashboard_summary() to authenticated, service_role;
