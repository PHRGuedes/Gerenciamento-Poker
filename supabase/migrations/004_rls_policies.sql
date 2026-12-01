-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 004: Row Level Security (RLS), privilégios mínimos e políticas de acesso
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Função auxiliar de autorização: public.is_active_manager()
-- Usa SECURITY DEFINER + search_path fixo para consultar public.profiles sem
-- recursão infinita de RLS e verificar se o usuário autenticado é gestor ativo.
-- -----------------------------------------------------------------------------
create or replace function public.is_active_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and ativo = true
      and role in ('gestor', 'socio_gestor')
  );
$$;

revoke execute on function public.is_active_manager() from public, anon;
grant execute on function public.is_active_manager() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Ativação obrigatória de RLS nas 8 tabelas do schema public
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.club_settings enable row level security;
alter table public.players enable row level security;
alter table public.transactions enable row level security;
alter table public.table_templates enable row level security;
alter table public.poker_tables enable row level security;
alter table public.expenses enable row level security;
alter table public.partner_withdrawals enable row level security;

-- -----------------------------------------------------------------------------
-- 3. Privilégios explícitos por tabela (Data API + Princípio do Menor Privilégio)
-- A role `anon` não recebe SELECT/INSERT/UPDATE/DELETE em nenhuma tabela.
-- A role `authenticated` recebe apenas as operações permitidas pelas regras de negócio.
-- -----------------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;

grant select, insert, update on public.profiles to authenticated;
grant select, update on public.club_settings to authenticated;
grant select, insert, update on public.players to authenticated;
grant select, insert, update on public.transactions to authenticated;
grant select, insert, update, delete on public.table_templates to authenticated;
grant select, insert, update on public.poker_tables to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.partner_withdrawals to authenticated;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- -----------------------------------------------------------------------------
-- 4. Políticas RLS explícitas por operação
-- Nota de performance: `(select auth.uid())` e `(select public.is_active_manager())`
-- usam initPlan do PostgreSQL (avaliados 1 vez por query, não 1 vez por linha).
-- -----------------------------------------------------------------------------

-- 4.1 profiles:
-- - Usuário autenticado lê o próprio perfil; gestores ativos leem todos os perfis.
-- - Gestores ativos podem inserir e atualizar perfis.
-- - DELETE bloqueado (ausência de grant DELETE e ausência de política FOR DELETE).
create policy profiles_select_own_or_manager
  on public.profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_active_manager())
  );

create policy profiles_insert_manager
  on public.profiles
  for insert
  to authenticated
  with check ((select public.is_active_manager()));

create policy profiles_update_manager
  on public.profiles
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()));

-- 4.2 club_settings (singleton id = 1):
-- - Apenas gestores ativos podem fazer SELECT e UPDATE.
-- - INSERT e DELETE bloqueados via RLS e grants.
create policy club_settings_select_manager
  on public.club_settings
  for select
  to authenticated
  using ((select public.is_active_manager()));

create policy club_settings_update_manager
  on public.club_settings
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()) and id = 1);

-- 4.3 players:
-- - Gestores ativos podem fazer SELECT, INSERT e UPDATE.
-- - DELETE bloqueado para preservar integridade histórica (usar ativo = false).
create policy players_select_manager
  on public.players
  for select
  to authenticated
  using ((select public.is_active_manager()));

create policy players_insert_manager
  on public.players
  for insert
  to authenticated
  with check ((select public.is_active_manager()));

create policy players_update_manager
  on public.players
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()));

-- 4.4 transactions:
-- - Gestores ativos podem fazer SELECT, INSERT e UPDATE (confirmação de saque Pix).
-- - DELETE bloqueado (livro-razão financeiro imutável).
create policy transactions_select_manager
  on public.transactions
  for select
  to authenticated
  using ((select public.is_active_manager()));

create policy transactions_insert_manager
  on public.transactions
  for insert
  to authenticated
  with check ((select public.is_active_manager()));

create policy transactions_update_manager
  on public.transactions
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()));

-- 4.5 table_templates:
-- - Gestores ativos podem fazer SELECT, INSERT, UPDATE e DELETE.
create policy table_templates_select_manager
  on public.table_templates
  for select
  to authenticated
  using ((select public.is_active_manager()));

create policy table_templates_insert_manager
  on public.table_templates
  for insert
  to authenticated
  with check ((select public.is_active_manager()));

create policy table_templates_update_manager
  on public.table_templates
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()));

create policy table_templates_delete_manager
  on public.table_templates
  for delete
  to authenticated
  using ((select public.is_active_manager()));

-- 4.6 poker_tables:
-- - Gestores ativos podem fazer SELECT, INSERT e UPDATE.
-- - DELETE bloqueado para preservar o histórico de apuração de rake.
create policy poker_tables_select_manager
  on public.poker_tables
  for select
  to authenticated
  using ((select public.is_active_manager()));

create policy poker_tables_insert_manager
  on public.poker_tables
  for insert
  to authenticated
  with check ((select public.is_active_manager()));

create policy poker_tables_update_manager
  on public.poker_tables
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()));

-- 4.7 expenses:
-- - Gestores ativos podem fazer SELECT, INSERT, UPDATE e DELETE.
create policy expenses_select_manager
  on public.expenses
  for select
  to authenticated
  using ((select public.is_active_manager()));

create policy expenses_insert_manager
  on public.expenses
  for insert
  to authenticated
  with check ((select public.is_active_manager()));

create policy expenses_update_manager
  on public.expenses
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()));

create policy expenses_delete_manager
  on public.expenses
  for delete
  to authenticated
  using ((select public.is_active_manager()));

-- 4.8 partner_withdrawals:
-- - Gestores ativos podem fazer SELECT, INSERT, UPDATE e DELETE.
create policy partner_withdrawals_select_manager
  on public.partner_withdrawals
  for select
  to authenticated
  using ((select public.is_active_manager()));

create policy partner_withdrawals_insert_manager
  on public.partner_withdrawals
  for insert
  to authenticated
  with check ((select public.is_active_manager()));

create policy partner_withdrawals_update_manager
  on public.partner_withdrawals
  for update
  to authenticated
  using ((select public.is_active_manager()))
  with check ((select public.is_active_manager()));

create policy partner_withdrawals_delete_manager
  on public.partner_withdrawals
  for delete
  to authenticated
  using ((select public.is_active_manager()));

commit;
