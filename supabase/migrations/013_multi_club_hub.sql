-- =============================================================================
-- Clube do Ph / Plataforma Multi-Casas (Opção A)
-- Migration 013: Tabela clubs, club_id em todas as entidades, RLS isolado,
-- Feature Flags, Hub Super Admin e convites de gestores por clube.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabela central de casas/clubes: public.clubs
-- -----------------------------------------------------------------------------
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  nome text not null,
  id_suprema text not null default '',
  plataforma text not null default 'Suprema',
  tipo_operacao text not null default 'online'
    check (tipo_operacao in ('online', 'fisica', 'hibrida')),
  chave_pix text not null default '',
  theme_color text not null default 'emerald'
    check (theme_color in ('emerald', 'amber', 'sky', 'rose', 'violet')),
  logo_url text,
  rake_padrao_percent numeric(5,2) not null default 5.00
    check (rake_padrao_percent >= 0 and rake_padrao_percent <= 100),
  cucurucho_padrao numeric(10,2) not null default 3.00
    check (cucurucho_padrao >= 0),
  divisao_socios_definida boolean not null default false,
  divisao_socios_json jsonb not null default '[]'::jsonb,
  features jsonb not null default '{"fiado": true, "mesas": true, "financeiro": true, "bar": false, "dealers": false, "torneios": false}'::jsonb,
  plano text not null default 'completo'
    check (plano in ('basico', 'completo', 'personalizado')),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'trg_clubs_updated_at'
  ) then
    create trigger trg_clubs_updated_at
      before update on public.clubs
      for each row
      execute function public.handle_updated_at();
  end if;
end $$;

-- Seed inicial do Clube do Ph migrando os parâmetros atuais de club_settings (id = 1)
insert into public.clubs (
  slug,
  nome,
  id_suprema,
  plataforma,
  tipo_operacao,
  chave_pix,
  theme_color,
  rake_padrao_percent,
  cucurucho_padrao,
  divisao_socios_definida,
  divisao_socios_json,
  features,
  plano,
  ativo
)
select
  'clube-do-ph',
  coalesce(cs.nome_clube, 'Clube do Ph'),
  coalesce(cs.id_suprema, '66724'),
  coalesce(cs.plataforma, 'Suprema'),
  'online',
  coalesce(cs.chave_pix, '039.678.821.10'),
  'emerald',
  coalesce(cs.rake_padrao_percent, 5.00),
  coalesce(cs.cucurucho_padrao, 3.00),
  coalesce(cs.divisao_socios_definida, false),
  coalesce(cs.divisao_socios_json, '[]'::jsonb),
  '{"fiado": true, "mesas": true, "financeiro": true, "bar": false, "dealers": false, "torneios": false}'::jsonb,
  'completo',
  true
from public.club_settings cs
where cs.id = 1
  and not exists (select 1 from public.clubs where slug = 'clube-do-ph');

insert into public.clubs (slug, nome, id_suprema, plataforma, tipo_operacao, chave_pix)
select 'clube-do-ph', 'Clube do Ph', '66724', 'Suprema', 'online', '039.678.821.10'
where not exists (select 1 from public.clubs where slug = 'clube-do-ph');

-- -----------------------------------------------------------------------------
-- 2. Evolução de public.profiles (club_id, is_super_admin, email)
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists club_id uuid references public.clubs(id) on delete set null,
  add column if not exists is_super_admin boolean not null default false,
  add column if not exists email text;

do $$
declare
  v_ph_club_id uuid;
begin
  select id into v_ph_club_id from public.clubs where slug = 'clube-do-ph' limit 1;

  update public.profiles p
     set club_id = coalesce(p.club_id, v_ph_club_id),
         email = coalesce(p.email, u.email),
         is_super_admin = case
           when lower(u.email) = 'ypedrow624@gmail.com' then true
           else p.is_super_admin
         end
    from auth.users u
   where u.id = p.id;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Tabela de convites / vínculo de gestores por clube
-- -----------------------------------------------------------------------------
create table if not exists public.club_invitations (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  email text not null unique,
  nome text not null,
  nick text,
  role text not null default 'gestor' check (role in ('gestor', 'socio_gestor')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_club_invitations_club_id
  on public.club_invitations (club_id);

-- -----------------------------------------------------------------------------
-- 4. Adição de club_id em todas as tabelas operacionais + backfill Clube do Ph
-- -----------------------------------------------------------------------------
alter table public.players
  add column if not exists club_id uuid references public.clubs(id) on delete cascade;

alter table public.transactions
  add column if not exists club_id uuid references public.clubs(id) on delete cascade;

alter table public.table_templates
  add column if not exists club_id uuid references public.clubs(id) on delete cascade;

alter table public.poker_tables
  add column if not exists club_id uuid references public.clubs(id) on delete cascade;

alter table public.expenses
  add column if not exists club_id uuid references public.clubs(id) on delete cascade;

alter table public.partner_withdrawals
  add column if not exists club_id uuid references public.clubs(id) on delete cascade;

alter table public.transaction_audit_logs
  add column if not exists club_id uuid references public.clubs(id) on delete cascade;

do $$
declare
  v_ph_club_id uuid;
begin
  select id into v_ph_club_id from public.clubs where slug = 'clube-do-ph' limit 1;

  update public.players set club_id = v_ph_club_id where club_id is null;
  update public.transactions set club_id = v_ph_club_id where club_id is null;
  update public.table_templates set club_id = v_ph_club_id where club_id is null;
  update public.poker_tables set club_id = v_ph_club_id where club_id is null;
  update public.expenses set club_id = v_ph_club_id where club_id is null;
  update public.partner_withdrawals set club_id = v_ph_club_id where club_id is null;
  update public.transaction_audit_logs set club_id = v_ph_club_id where club_id is null;
end $$;

alter table public.players alter column club_id set not null;
alter table public.transactions alter column club_id set not null;
alter table public.table_templates alter column club_id set not null;
alter table public.poker_tables alter column club_id set not null;
alter table public.expenses alter column club_id set not null;
alter table public.partner_withdrawals alter column club_id set not null;
alter table public.transaction_audit_logs alter column club_id set not null;

create index if not exists idx_players_club_nick on public.players (club_id, nick);
create index if not exists idx_transactions_club_created on public.transactions (club_id, created_at desc);
create index if not exists idx_poker_tables_club_status on public.poker_tables (club_id, status, opened_at desc);
create index if not exists idx_expenses_club_data on public.expenses (club_id, data_despesa desc);
create index if not exists idx_withdrawals_club_data on public.partner_withdrawals (club_id, data_retirada desc);
create index if not exists idx_audit_logs_club_performed on public.transaction_audit_logs (club_id, performed_at desc);

-- -----------------------------------------------------------------------------
-- 5. Funções de segurança multi-tenant (RLS + Super Admin)
-- -----------------------------------------------------------------------------
create or replace function public.is_super_admin()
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
      and is_super_admin = true
  );
$$;

create or replace function public.current_user_club_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select club_id
  from public.profiles
  where id = (select auth.uid())
    and ativo = true
  limit 1;
$$;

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
      or p_club_id = public.current_user_club_id()
    );
$$;

revoke execute on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

revoke execute on function public.current_user_club_id() from public, anon;
grant execute on function public.current_user_club_id() to authenticated, service_role;

revoke execute on function public.can_access_club(uuid) from public, anon;
grant execute on function public.can_access_club(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. RLS em public.clubs e public.club_invitations + atualização das policies existentes
-- -----------------------------------------------------------------------------
alter table public.clubs enable row level security;
alter table public.club_invitations enable row level security;

grant select, insert, update on public.clubs to authenticated;
grant select, insert, update, delete on public.club_invitations to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'clubs' and policyname = 'clubs_select_access'
  ) then
    create policy clubs_select_access
      on public.clubs
      for select
      to authenticated
      using ((select public.can_access_club(id)));
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'clubs' and policyname = 'clubs_insert_super_admin'
  ) then
    create policy clubs_insert_super_admin
      on public.clubs
      for insert
      to authenticated
      with check ((select public.is_super_admin()));
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'clubs' and policyname = 'clubs_update_access'
  ) then
    create policy clubs_update_access
      on public.clubs
      for update
      to authenticated
      using ((select public.can_access_club(id)))
      with check ((select public.can_access_club(id)));
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'club_invitations' and policyname = 'club_invitations_all_super_admin'
  ) then
    create policy club_invitations_all_super_admin
      on public.club_invitations
      for all
      to authenticated
      using ((select public.is_super_admin()))
      with check ((select public.is_super_admin()));
  end if;
end $$;

-- Atualiza policies das tabelas existentes com isolamento por club_id
alter policy profiles_select_own_or_manager on public.profiles
  using (
    id = (select auth.uid())
    or (select public.is_super_admin())
    or ((select public.is_active_manager()) and club_id = (select public.current_user_club_id()))
  );

alter policy profiles_insert_manager on public.profiles
  with check (
    (select public.is_super_admin())
    or ((select public.is_active_manager()) and club_id = (select public.current_user_club_id()))
  );

alter policy profiles_update_manager on public.profiles
  using (
    (select public.is_super_admin())
    or ((select public.is_active_manager()) and club_id = (select public.current_user_club_id()))
  )
  with check (
    (select public.is_super_admin())
    or ((select public.is_active_manager()) and club_id = (select public.current_user_club_id()))
  );

alter policy players_select_manager on public.players using ((select public.can_access_club(club_id)));
alter policy players_insert_manager on public.players with check ((select public.can_access_club(club_id)));
alter policy players_update_manager on public.players
  using ((select public.can_access_club(club_id)))
  with check ((select public.can_access_club(club_id)));

alter policy transactions_select_manager on public.transactions using ((select public.can_access_club(club_id)));
alter policy transactions_insert_manager on public.transactions with check ((select public.can_access_club(club_id)));
alter policy transactions_update_manager on public.transactions
  using ((select public.can_access_club(club_id)))
  with check ((select public.can_access_club(club_id)));
alter policy transactions_delete_manager on public.transactions using ((select public.can_access_club(club_id)));

alter policy table_templates_select_manager on public.table_templates using ((select public.can_access_club(club_id)));
alter policy table_templates_insert_manager on public.table_templates with check ((select public.can_access_club(club_id)));
alter policy table_templates_update_manager on public.table_templates
  using ((select public.can_access_club(club_id)))
  with check ((select public.can_access_club(club_id)));
alter policy table_templates_delete_manager on public.table_templates using ((select public.can_access_club(club_id)));

alter policy poker_tables_select_manager on public.poker_tables using ((select public.can_access_club(club_id)));
alter policy poker_tables_insert_manager on public.poker_tables with check ((select public.can_access_club(club_id)));
alter policy poker_tables_update_manager on public.poker_tables
  using ((select public.can_access_club(club_id)))
  with check ((select public.can_access_club(club_id)));

alter policy expenses_select_manager on public.expenses using ((select public.can_access_club(club_id)));
alter policy expenses_insert_manager on public.expenses with check ((select public.can_access_club(club_id)));
alter policy expenses_update_manager on public.expenses
  using ((select public.can_access_club(club_id)))
  with check ((select public.can_access_club(club_id)));
alter policy expenses_delete_manager on public.expenses using ((select public.can_access_club(club_id)));

alter policy partner_withdrawals_select_manager on public.partner_withdrawals using ((select public.can_access_club(club_id)));
alter policy partner_withdrawals_insert_manager on public.partner_withdrawals with check ((select public.can_access_club(club_id)));
alter policy partner_withdrawals_update_manager on public.partner_withdrawals
  using ((select public.can_access_club(club_id)))
  with check ((select public.can_access_club(club_id)));
alter policy partner_withdrawals_delete_manager on public.partner_withdrawals using ((select public.can_access_club(club_id)));

alter policy audit_logs_select_manager on public.transaction_audit_logs using ((select public.can_access_club(club_id)));
alter policy audit_logs_insert_manager on public.transaction_audit_logs with check ((select public.can_access_club(club_id)));

-- -----------------------------------------------------------------------------
-- 7. Trigger de signup + RPC de vínculo de gestor por e-mail
-- -----------------------------------------------------------------------------
create or replace function public.handle_allowed_manager_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ph_club_id uuid;
  v_invite public.club_invitations%rowtype;
begin
  select id into v_ph_club_id from public.clubs where slug = 'clube-do-ph' limit 1;

  select *
    into v_invite
    from public.club_invitations
   where lower(email) = lower(new.email)
   limit 1;

  if found then
    insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
    values (new.id, v_invite.club_id, new.email, v_invite.nome, v_invite.nick, v_invite.role, false, true)
    on conflict (id) do update
      set club_id = excluded.club_id,
          email = excluded.email,
          nome = excluded.nome,
          nick = excluded.nick,
          role = excluded.role,
          ativo = true;
  elsif lower(new.email) = 'ypedrow624@gmail.com' then
    insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
    values (new.id, v_ph_club_id, new.email, 'Pedro Henrique', 'beiyashii', 'gestor', true, true)
    on conflict (id) do update
      set club_id = coalesce(public.profiles.club_id, excluded.club_id),
          email = excluded.email,
          is_super_admin = true,
          ativo = true;
  elsif lower(new.email) = 'pedrolucasassisvilela@gmail.com' then
    insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
    values (new.id, v_ph_club_id, new.email, 'Pedro', 'Plebeu louco', 'socio_gestor', false, true)
    on conflict (id) do update
      set club_id = coalesce(public.profiles.club_id, excluded.club_id),
          email = excluded.email,
          ativo = true;
  end if;

  return new;
end;
$$;

create or replace function public.invite_or_link_club_manager(
  p_club_id uuid,
  p_email text,
  p_nome text,
  p_nick text default null,
  p_role text default 'gestor'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(p_email));
  v_nome text := btrim(p_nome);
  v_nick text := nullif(btrim(p_nick), '');
  v_role text := case when p_role = 'socio_gestor' then 'socio_gestor' else 'gestor' end;
  v_auth_user_id uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Apenas o administrador geral pode vincular gestores a casas.';
  end if;

  if p_club_id is null or v_email = '' or v_nome = '' then
    raise exception 'Clube, e-mail e nome do gestor são obrigatórios.';
  end if;

  insert into public.club_invitations (club_id, email, nome, nick, role, created_by)
  values (p_club_id, v_email, v_nome, v_nick, v_role, auth.uid())
  on conflict (email) do update
    set club_id = excluded.club_id,
        nome = excluded.nome,
        nick = excluded.nick,
        role = excluded.role;

  select id
    into v_auth_user_id
    from auth.users
   where lower(email) = v_email
   limit 1;

  if v_auth_user_id is not null then
    insert into public.profiles (id, club_id, email, nome, nick, role, ativo)
    values (v_auth_user_id, p_club_id, v_email, v_nome, v_nick, v_role, true)
    on conflict (id) do update
      set club_id = excluded.club_id,
          email = excluded.email,
          nome = excluded.nome,
          nick = excluded.nick,
          role = excluded.role,
          ativo = true;

    return jsonb_build_object('linked', true, 'email', v_email);
  end if;

  return jsonb_build_object('linked', false, 'email', v_email);
end;
$$;

revoke execute on function public.invite_or_link_club_manager(uuid, text, text, text, text) from public, anon;
grant execute on function public.invite_or_link_club_manager(uuid, text, text, text, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 8. Atualização das RPCs de negócio e agregação para isolamento por club_id
-- -----------------------------------------------------------------------------
create or replace function public.registrar_movimentacao(
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_observacoes text default null,
  p_forcar_limite boolean default false,
  p_valor_pago numeric default 0,
  p_gerar_saque_pix boolean default true
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_transaction public.transactions%rowtype;
  v_pending record;
  v_valor numeric(12,2);
  v_pago_inicial numeric(12,2) := 0;
  v_fiado_restante numeric(12,2);
  v_novo_saldo numeric(12,2);
  v_abatido numeric(12,2) := 0;
  v_saque numeric(12,2) := 0;
  v_status_saque text := 'nao_aplicavel';
  v_status_pagamento text := 'nao_aplicavel';
  v_valor_pago_ou_abatido numeric(12,2) := 0;
  v_valor_recebido_pix numeric(12,2) := 0;
  v_pagamento_confirmado_at timestamptz := null;
  v_pagamento_confirmado_by uuid := null;
  v_disponivel_fiado numeric(12,2);
  v_restante_distribuir numeric(12,2) := 0;
  v_falta_card numeric(12,2);
  v_aplicar numeric(12,2);
  v_novo_abatido_card numeric(12,2);
  v_gerar_pix boolean := coalesce(p_gerar_saque_pix, true);
begin
  if p_player_id is null then
    raise exception 'O identificador do jogador (p_player_id) é obrigatório.';
  end if;

  if p_valor is null or round(p_valor, 2) <= 0 then
    raise exception 'O valor da movimentação deve ser maior que zero.';
  end if;

  v_valor := round(p_valor, 2);

  select *
    into v_player
    from public.players
   where id = p_player_id
     for update;

  if not found then
    raise exception 'Jogador não encontrado para o ID informado (%).', p_player_id;
  end if;

  if not public.can_access_club(v_player.club_id) then
    raise exception 'Sem permissão para movimentar jogadores deste clube.';
  end if;

  case p_tipo
    when 'buyin_pix' then
      v_novo_saldo := v_player.saldo_atual;
      v_status_pagamento := 'pago';
      v_pago_inicial := v_valor;
      v_valor_pago_ou_abatido := v_valor;
      v_valor_recebido_pix := v_valor;
      v_pagamento_confirmado_at := now();
      v_pagamento_confirmado_by := auth.uid();
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'buyin_fiado' then
      v_pago_inicial := round(coalesce(p_valor_pago, 0), 2);
      if v_pago_inicial < 0 or v_pago_inicial >= v_valor then
        raise exception 'Para pagamento parcial, o valor já pago deve ser entre R$ 0,00 e menor que R$ %.', to_char(v_valor, 'FM999999990D00');
      end if;

      v_fiado_restante := v_valor - v_pago_inicial;

      if not coalesce(p_forcar_limite, false)
         and (v_player.saldo_atual - v_fiado_restante) < (-v_player.limite_fiado) then
        v_disponivel_fiado := greatest(0::numeric, v_player.limite_fiado + v_player.saldo_atual);
        raise exception
          'Limite de fiado excedido para "%" (saldo atual: R$ %, limite de fiado: R$ %, disponível: R$ %).',
          v_player.nick,
          to_char(v_player.saldo_atual, 'FM999999990D00'),
          to_char(v_player.limite_fiado, 'FM999999990D00'),
          to_char(v_disponivel_fiado, 'FM999999990D00');
      end if;

      v_novo_saldo := v_player.saldo_atual - v_fiado_restante;
      v_status_pagamento := 'pendente';
      v_valor_pago_ou_abatido := v_pago_inicial;
      v_valor_recebido_pix := v_pago_inicial;
      v_pagamento_confirmado_at := case when v_pago_inicial > 0 then now() else null end;
      v_pagamento_confirmado_by := case when v_pago_inicial > 0 then auth.uid() else null end;
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'pagamento_fiado' then
      v_novo_saldo := v_player.saldo_atual + v_valor;
      v_status_pagamento := 'nao_aplicavel';
      v_valor_pago_ou_abatido := 0;
      v_valor_recebido_pix := v_valor;
      v_pagamento_confirmado_at := now();
      v_pagamento_confirmado_by := auth.uid();
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

      v_restante_distribuir := v_valor;

      for v_pending in
        select id, valor, valor_pago_ou_abatido
          from public.transactions
         where player_id = v_player.id
           and tipo = 'buyin_fiado'
           and status_pagamento = 'pendente'
         order by created_at asc, id asc
           for update
      loop
        exit when v_restante_distribuir <= 0;

        v_falta_card := greatest(0::numeric, v_pending.valor - v_pending.valor_pago_ou_abatido);
        if v_falta_card <= 0 then
          continue;
        end if;

        v_aplicar := least(v_restante_distribuir, v_falta_card);
        v_novo_abatido_card := v_pending.valor_pago_ou_abatido + v_aplicar;

        if v_novo_abatido_card >= v_pending.valor then
          update public.transactions
             set valor_pago_ou_abatido = v_pending.valor,
                 status_pagamento = 'pago',
                 pagamento_confirmado_at = now(),
                 pagamento_confirmado_by = auth.uid()
           where id = v_pending.id;
        else
          update public.transactions
             set valor_pago_ou_abatido = v_novo_abatido_card
           where id = v_pending.id;
        end if;

        v_restante_distribuir := v_restante_distribuir - v_aplicar;
      end loop;

    when 'cashout' then
      v_abatido := least(v_valor, greatest(0::numeric, -v_player.saldo_atual));

      if v_gerar_pix then
        v_saque := v_valor - v_abatido;
        v_novo_saldo := v_player.saldo_atual + v_abatido;
        v_status_saque := case when v_saque > 0 then 'pendente' else 'nao_aplicavel' end;
      else
        v_saque := 0;
        v_novo_saldo := v_player.saldo_atual + v_valor;
        v_status_saque := 'nao_aplicavel';
      end if;

      v_status_pagamento := 'nao_aplicavel';
      v_valor_pago_ou_abatido := 0;
      v_valor_recebido_pix := 0;

      if v_abatido > 0 then
        v_restante_distribuir := v_abatido;

        for v_pending in
          select id, valor, valor_pago_ou_abatido
            from public.transactions
           where player_id = v_player.id
             and tipo = 'buyin_fiado'
             and status_pagamento = 'pendente'
           order by created_at asc, id asc
             for update
        loop
          exit when v_restante_distribuir <= 0;

          v_falta_card := greatest(0::numeric, v_pending.valor - v_pending.valor_pago_ou_abatido);
          if v_falta_card <= 0 then
            continue;
          end if;

          v_aplicar := least(v_restante_distribuir, v_falta_card);
          v_novo_abatido_card := v_pending.valor_pago_ou_abatido + v_aplicar;

          if v_novo_abatido_card >= v_pending.valor then
            update public.transactions
               set valor_pago_ou_abatido = v_pending.valor,
                   status_pagamento = 'descontado_no_saque',
                   pagamento_confirmado_at = now(),
                   pagamento_confirmado_by = auth.uid()
             where id = v_pending.id;
          else
            update public.transactions
               set valor_pago_ou_abatido = v_novo_abatido_card
             where id = v_pending.id;
          end if;

          v_restante_distribuir := v_restante_distribuir - v_aplicar;
        end loop;
      end if;

    else
      raise exception
        'Tipo de movimentação inválido: "%". Valores aceitos: buyin_pix, buyin_fiado, pagamento_fiado, cashout.',
        coalesce(p_tipo, 'NULL');
  end case;

  if v_novo_saldo is distinct from v_player.saldo_atual then
    update public.players
       set saldo_atual = v_novo_saldo
     where id = v_player.id;
  end if;

  insert into public.transactions (
    club_id,
    player_id,
    tipo,
    valor,
    valor_abatido_fiado,
    valor_saque_pix,
    status_saque,
    status_pagamento,
    valor_pago_inicial,
    valor_pago_ou_abatido,
    valor_recebido_pix,
    marcado_pago_direto,
    gerar_saque_pix,
    pagamento_confirmado_at,
    pagamento_confirmado_by,
    observacoes,
    created_by
  )
  values (
    v_player.club_id,
    v_player.id,
    p_tipo,
    v_valor,
    v_abatido,
    v_saque,
    v_status_saque,
    v_status_pagamento,
    v_pago_inicial,
    v_valor_pago_ou_abatido,
    v_valor_recebido_pix,
    false,
    v_gerar_pix,
    v_pagamento_confirmado_at,
    v_pagamento_confirmado_by,
    nullif(btrim(p_observacoes), ''),
    auth.uid()
  )
  returning * into v_transaction;

  return v_transaction;
end;
$$;

create or replace function public.log_transaction_delete()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player_nick text;
  v_player_nome text;
begin
  select nick, nome
    into v_player_nick, v_player_nome
    from public.players
   where id = old.player_id;

  insert into public.transaction_audit_logs (
    club_id,
    transaction_id,
    player_id,
    player_nick,
    player_nome,
    acao,
    dados_anteriores,
    dados_novos,
    performed_by
  )
  values (
    old.club_id,
    old.id,
    old.player_id,
    v_player_nick,
    v_player_nome,
    'exclusao',
    jsonb_build_object(
      'player_id', old.player_id,
      'tipo', old.tipo,
      'valor', old.valor,
      'valor_pago_inicial', old.valor_pago_inicial,
      'gerar_saque_pix', old.gerar_saque_pix,
      'status_pagamento', old.status_pagamento,
      'status_saque', old.status_saque,
      'observacoes', old.observacoes,
      'created_at', old.created_at
    ),
    null,
    auth.uid()
  );

  return old;
end;
$$;

create or replace function public.editar_movimentacao(
  p_transaction_id uuid,
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_valor_pago numeric default 0,
  p_gerar_saque_pix boolean default true,
  p_observacoes text default null
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old_tx public.transactions%rowtype;
  v_updated_tx public.transactions%rowtype;
  v_valor numeric(12,2);
  v_pago_inicial numeric(12,2) := 0;
  v_player_nick text;
  v_player_nome text;
  v_player_club_id uuid;
  v_new_gerar_pix boolean;
  v_new_obs text;
begin
  if p_transaction_id is null or p_player_id is null then
    raise exception 'Identificadores da transação e do jogador são obrigatórios.';
  end if;

  if p_valor is null or round(p_valor, 2) <= 0 then
    raise exception 'O valor da movimentação deve ser maior que zero.';
  end if;

  if p_tipo not in ('buyin_pix', 'buyin_fiado', 'pagamento_fiado', 'cashout', 'ajuste') then
    raise exception 'Tipo de movimentação inválido (%).', coalesce(p_tipo, 'NULL');
  end if;

  v_valor := round(p_valor, 2);

  select *
    into v_old_tx
    from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception 'Lançamento não encontrado (%).', p_transaction_id;
  end if;

  if p_tipo = 'buyin_fiado' then
    v_pago_inicial := round(coalesce(p_valor_pago, 0), 2);
    if v_pago_inicial < 0 or v_pago_inicial >= v_valor then
      raise exception 'O valor já pago deve ser entre R$ 0,00 e menor que o total de fichas.';
    end if;
  elsif p_tipo = 'buyin_pix' then
    v_pago_inicial := v_valor;
  end if;

  if v_old_tx.player_id = p_player_id then
    perform 1 from public.players where id = p_player_id for update;
  elsif v_old_tx.player_id < p_player_id then
    perform 1 from public.players where id = v_old_tx.player_id for update;
    perform 1 from public.players where id = p_player_id for update;
  else
    perform 1 from public.players where id = p_player_id for update;
    perform 1 from public.players where id = v_old_tx.player_id for update;
  end if;

  select nick, nome, club_id
    into v_player_nick, v_player_nome, v_player_club_id
    from public.players
   where id = p_player_id;

  if v_player_club_id is null or v_player_club_id <> v_old_tx.club_id then
    raise exception 'O jogador selecionado não pertence ao mesmo clube deste lançamento.';
  end if;

  v_new_gerar_pix := case
    when p_tipo = 'cashout' then coalesce(p_gerar_saque_pix, true)
    else true
  end;
  v_new_obs := nullif(btrim(p_observacoes), '');

  insert into public.transaction_audit_logs (
    club_id,
    transaction_id,
    player_id,
    player_nick,
    player_nome,
    acao,
    dados_anteriores,
    dados_novos,
    performed_by
  )
  values (
    v_old_tx.club_id,
    v_old_tx.id,
    p_player_id,
    v_player_nick,
    v_player_nome,
    'edicao',
    jsonb_build_object(
      'player_id', v_old_tx.player_id,
      'tipo', v_old_tx.tipo,
      'valor', v_old_tx.valor,
      'valor_pago_inicial', v_old_tx.valor_pago_inicial,
      'gerar_saque_pix', v_old_tx.gerar_saque_pix,
      'observacoes', v_old_tx.observacoes
    ),
    jsonb_build_object(
      'player_id', p_player_id,
      'tipo', p_tipo,
      'valor', v_valor,
      'valor_pago_inicial', v_pago_inicial,
      'gerar_saque_pix', v_new_gerar_pix,
      'observacoes', v_new_obs
    ),
    auth.uid()
  );

  update public.transactions
     set player_id = p_player_id,
         tipo = p_tipo,
         valor = v_valor,
         valor_pago_inicial = v_pago_inicial,
         marcado_pago_direto = case
           when p_tipo = 'buyin_fiado' then v_old_tx.marcado_pago_direto
           else false
         end,
         gerar_saque_pix = v_new_gerar_pix,
         observacoes = v_new_obs
   where id = p_transaction_id;

  perform public.recalcular_jogador(v_old_tx.player_id);

  if v_old_tx.player_id <> p_player_id then
    perform public.recalcular_jogador(p_player_id);
  end if;

  select *
    into v_updated_tx
    from public.transactions
   where id = p_transaction_id;

  return v_updated_tx;
end;
$$;

create or replace function public.get_caixa_summary(p_club_id uuid default null)
returns jsonb
language plpgsql
stable
security invoker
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
  into v_result
  from public.transactions
  where club_id = v_club_id;

  return v_result;
end;
$$;

grant execute on function public.get_caixa_summary(uuid) to authenticated, service_role;

create or replace function public.get_dashboard_summary(p_club_id uuid default null)
returns jsonb
language plpgsql
stable
security invoker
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
    select round(coalesce(sum(valor), 0), 2) as total_despesas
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

grant execute on function public.get_dashboard_summary(uuid) to authenticated, service_role;

-- Adiciona clubs e club_invitations ao Supabase Realtime
do $$
declare
  v_table text;
  v_tables text[] := array['clubs', 'club_invitations'];
begin
  foreach v_table in array v_tables loop
    if not exists (
      select 1
        from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end $$;
