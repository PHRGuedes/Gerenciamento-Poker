-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 009: Identificação de Saque de Rake em partner_withdrawals
-- =============================================================================

alter table public.partner_withdrawals
  add column if not exists tipo_retirada text not null default 'socio'
    check (tipo_retirada in ('socio', 'rake'));

create index if not exists idx_partner_withdrawals_tipo_retirada
  on public.partner_withdrawals (tipo_retirada, data_retirada desc);
