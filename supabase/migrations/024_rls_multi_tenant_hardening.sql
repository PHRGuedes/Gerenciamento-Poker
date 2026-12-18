-- =============================================================================
-- Migration 024: Hardening RLS multi-tenant e privilégios mínimos para SaaS
-- Idempotente e não destrutiva; preserva integralmente a lógica financeira.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. can_access_club: exige clube ativo (clubs.ativo = true) para gestores
--    comuns, permitindo ao Super Admin acessar inclusive casas inativas no Hub.
-- -----------------------------------------------------------------------------
create or replace function public.can_access_club(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_active_manager()
    and (
      public.is_super_admin()
      or (
        p_club_id = public.current_user_club_id()
        and exists (
          select 1
            from public.clubs c
           where c.id = p_club_id
             and c.ativo = true
        )
      )
    );
$$;

revoke execute on function public.can_access_club(uuid) from public, anon;
grant execute on function public.can_access_club(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. profiles: impede auto-promoção a is_super_admin ou troca de club_id/role
--    via API REST. Gestão de equipe continua via RPCs SECURITY DEFINER (014).
-- -----------------------------------------------------------------------------
alter policy profiles_insert_manager on public.profiles
  with check ((select public.is_super_admin()));

alter policy profiles_update_manager on public.profiles
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- -----------------------------------------------------------------------------
-- 3. club_settings (tabela legada): restringe acesso apenas ao Super Admin
-- -----------------------------------------------------------------------------
alter policy club_settings_select_manager on public.club_settings
  using ((select public.is_super_admin()));

alter policy club_settings_update_manager on public.club_settings
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()) and id = 1);

-- -----------------------------------------------------------------------------
-- 4. Revoga EXECUTE de PUBLIC/anon em funções auxiliares e agregações
-- -----------------------------------------------------------------------------
revoke execute on function public.recalcular_jogador(uuid) from public, anon;
grant execute on function public.recalcular_jogador(uuid) to authenticated, service_role;

revoke execute on function public.get_caixa_summary(uuid) from public, anon;
grant execute on function public.get_caixa_summary(uuid) to authenticated, service_role;

revoke execute on function public.get_dashboard_summary(uuid) from public, anon;
grant execute on function public.get_dashboard_summary(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Escopo por club_id para unicidade de id_suprema e nome_modelo
--    (evita colisão e vazamento entre clubes distintos na plataforma)
-- -----------------------------------------------------------------------------
alter table public.players
  drop constraint if exists players_id_suprema_key;

create unique index if not exists idx_players_club_id_suprema_unique
  on public.players (club_id, id_suprema)
  where id_suprema is not null;

alter table public.table_templates
  drop constraint if exists table_templates_nome_modelo_key;

create unique index if not exists idx_table_templates_club_nome_modelo_unique
  on public.table_templates (club_id, nome_modelo);

commit;
