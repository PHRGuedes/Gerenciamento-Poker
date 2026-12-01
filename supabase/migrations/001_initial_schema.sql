-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 001: Schema inicial, chaves estrangeiras, constraints, índices e triggers
-- =============================================================================

begin;

-- Função utilitária para atualização automática da coluna updated_at
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. profiles (gestores autenticados via Supabase Auth)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  nick text,
  role text not null check (role in ('gestor', 'socio_gestor')),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. club_settings (registro único id = 1 com parâmetros gerais do clube)
-- -----------------------------------------------------------------------------
create table if not exists public.club_settings (
  id integer primary key default 1 check (id = 1),
  nome_clube text not null,
  id_suprema text not null,
  plataforma text not null,
  chave_pix text not null,
  rake_padrao_percent numeric(5,2) not null default 5.00 check (rake_padrao_percent >= 0 and rake_padrao_percent <= 100),
  cucurucho_padrao numeric(10,2) not null default 3.00 check (cucurucho_padrao >= 0),
  divisao_socios_definida boolean not null default false,
  divisao_socios_json jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. players (cadastro de jogadores e conta corrente de fiado/crédito)
-- -----------------------------------------------------------------------------
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  nick text not null,
  id_suprema text not null unique,
  telefone text,
  funcao text not null default 'jogador' check (funcao in ('gestor', 'socio_gestor', 'jogador')),
  limite_fiado numeric(12,2) not null default 0 check (limite_fiado >= 0),
  saldo_atual numeric(12,2) not null default 0,
  ativo boolean not null default true,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. transactions (histórico financeiro de buy-ins, fiado, pagamentos e cashouts)
-- -----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  tipo text not null check (tipo in ('buyin_pix', 'buyin_fiado', 'pagamento_fiado', 'cashout', 'ajuste')),
  valor numeric(12,2) not null check (valor > 0),
  valor_abatido_fiado numeric(12,2) not null default 0 check (valor_abatido_fiado >= 0),
  valor_saque_pix numeric(12,2) not null default 0 check (valor_saque_pix >= 0),
  status_saque text not null default 'nao_aplicavel' check (status_saque in ('nao_aplicavel', 'pendente', 'pago')),
  observacoes text,
  created_by uuid references auth.users(id) on delete set null,
  paid_by uuid references auth.users(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. table_templates (modelos reutilizáveis para abertura rápida de mesas)
-- -----------------------------------------------------------------------------
create table if not exists public.table_templates (
  id uuid primary key default gen_random_uuid(),
  nome_modelo text not null unique,
  modalidade text not null,
  tipo_jogo text not null,
  blinds_ou_buyin text not null,
  cucurucho_valor numeric(10,2) not null default 3.00 check (cucurucho_valor >= 0),
  rake_percent numeric(5,2) not null default 5.00 check (rake_percent >= 0 and rake_percent <= 100),
  observacoes text,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 6. poker_tables (ciclo de vida das mesas abertas/encerradas e apuração de rake)
-- -----------------------------------------------------------------------------
create table if not exists public.poker_tables (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references public.table_templates(id) on delete set null,
  nome_mesa text not null,
  modalidade text not null,
  tipo_jogo text not null,
  blinds_ou_buyin text not null,
  cucurucho_valor numeric(10,2) not null default 3.00 check (cucurucho_valor >= 0),
  rake_percent numeric(5,2) not null default 5.00 check (rake_percent >= 0 and rake_percent <= 100),
  status text not null default 'aberta' check (status in ('aberta', 'encerrada')),
  rake_gerado numeric(12,2) not null default 0 check (rake_gerado >= 0),
  observacoes_abertura text,
  observacoes_fechamento text,
  opened_by uuid references auth.users(id) on delete set null,
  closed_by uuid references auth.users(id) on delete set null,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

-- -----------------------------------------------------------------------------
-- 7. expenses (despesas operacionais do clube)
-- -----------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  descricao text not null,
  categoria text not null check (categoria in ('diamantes_suprema', 'taxa_liga', 'rakeback_promocional', 'outros')),
  valor numeric(12,2) not null check (valor > 0),
  data_despesa date not null default current_date,
  observacoes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 8. partner_withdrawals (retiradas/distribuições aos sócios)
-- -----------------------------------------------------------------------------
create table if not exists public.partner_withdrawals (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid references auth.users(id) on delete set null,
  nome_socio text not null,
  valor numeric(12,2) not null check (valor > 0),
  data_retirada date not null default current_date,
  observacoes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Índices de performance
-- -----------------------------------------------------------------------------
create index if not exists idx_players_id_suprema
  on public.players (id_suprema);

create index if not exists idx_players_nick
  on public.players (nick);

create index if not exists idx_transactions_player_created_at
  on public.transactions (player_id, created_at desc);

create index if not exists idx_transactions_status_saque
  on public.transactions (status_saque);

create index if not exists idx_poker_tables_status_opened_at
  on public.poker_tables (status, opened_at desc);

create index if not exists idx_expenses_data_despesa
  on public.expenses (data_despesa desc);

create index if not exists idx_partner_withdrawals_data_retirada
  on public.partner_withdrawals (data_retirada desc);

-- -----------------------------------------------------------------------------
-- Triggers de atualização automática de updated_at
-- -----------------------------------------------------------------------------
drop trigger if exists trg_club_settings_updated_at on public.club_settings;
create trigger trg_club_settings_updated_at
  before update on public.club_settings
  for each row
  execute function public.handle_updated_at();

drop trigger if exists trg_players_updated_at on public.players;
create trigger trg_players_updated_at
  before update on public.players
  for each row
  execute function public.handle_updated_at();

commit;
