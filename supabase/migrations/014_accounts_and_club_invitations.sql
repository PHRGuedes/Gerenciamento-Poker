-- =============================================================================
-- Migration 014: Criação de contas + convite de gestores por clube (e-mail)
-- =============================================================================

-- 1. Colunas de rastreio de aceite em public.club_invitations
alter table public.club_invitations
  add column if not exists accepted_at timestamptz,
  add column if not exists accepted_by uuid references auth.users(id) on delete set null;

update public.club_invitations ci
   set email = lower(btrim(ci.email)),
       accepted_at = coalesce(ci.accepted_at, ci.created_at),
       accepted_by = coalesce(ci.accepted_by, p.id)
  from public.profiles p
 where lower(p.email) = lower(ci.email)
   and p.club_id = ci.club_id
   and ci.accepted_at is null;

-- 2. RLS para cada clube gerenciar seus próprios convites (sem remover política do super admin)
do $$
begin
  if not exists (
    select 1
      from pg_policies
     where schemaname = 'public'
       and tablename = 'club_invitations'
       and policyname = 'club_invitations_club_access'
  ) then
    create policy club_invitations_club_access
      on public.club_invitations
      for all
      to authenticated
      using ((select public.can_access_club(club_id)))
      with check ((select public.can_access_club(club_id)));
  end if;
end $$;

-- 3. Trigger de cadastro de conta (auth.users -> public.profiles)
--    - Se já houver convite em club_invitations, vincula automaticamente ao clube com ativo = true.
--    - Se ainda não houver convite, cria perfil com club_id = null e ativo = false (aguardando convite).
create or replace function public.handle_allowed_manager_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ph_club_id uuid;
  v_invite public.club_invitations%rowtype;
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_meta_nome text := nullif(btrim(coalesce(new.raw_user_meta_data->>'nome', '')), '');
  v_meta_nick text := nullif(btrim(coalesce(new.raw_user_meta_data->>'nick', '')), '');
begin
  if v_email = '' then
    return new;
  end if;

  select id into v_ph_club_id from public.clubs where slug = 'clube-do-ph' limit 1;

  select *
    into v_invite
    from public.club_invitations
   where lower(email) = v_email
   order by created_at desc
   limit 1;

  if found then
    insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
    values (
      new.id,
      v_invite.club_id,
      v_email,
      coalesce(v_meta_nome, nullif(btrim(v_invite.nome), ''), split_part(v_email, '@', 1)),
      coalesce(v_meta_nick, v_invite.nick),
      v_invite.role,
      false,
      true
    )
    on conflict (id) do update
      set club_id = excluded.club_id,
          email = excluded.email,
          nome = excluded.nome,
          nick = coalesce(excluded.nick, public.profiles.nick),
          role = excluded.role,
          ativo = true;

    update public.club_invitations
       set accepted_at = now(),
           accepted_by = new.id
     where id = v_invite.id;
  elsif v_email = 'ypedrow624@gmail.com' then
    insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
    values (new.id, v_ph_club_id, v_email, coalesce(v_meta_nome, 'Pedro Henrique'), coalesce(v_meta_nick, 'beiyashii'), 'gestor', true, true)
    on conflict (id) do update
      set club_id = coalesce(public.profiles.club_id, excluded.club_id),
          email = excluded.email,
          is_super_admin = true,
          ativo = true;
  elsif v_email = 'pedrolucasassisvilela@gmail.com' then
    insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
    values (new.id, v_ph_club_id, v_email, coalesce(v_meta_nome, 'Pedro'), coalesce(v_meta_nick, 'Plebeu louco'), 'socio_gestor', false, true)
    on conflict (id) do update
      set club_id = coalesce(public.profiles.club_id, excluded.club_id),
          email = excluded.email,
          ativo = true;
  else
    insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
    values (
      new.id,
      null,
      v_email,
      coalesce(v_meta_nome, split_part(v_email, '@', 1)),
      v_meta_nick,
      'gestor',
      false,
      false
    )
    on conflict (id) do update
      set email = excluded.email,
          nome = coalesce(nullif(btrim(public.profiles.nome), ''), excluded.nome),
          nick = coalesce(public.profiles.nick, excluded.nick);
  end if;

  return new;
end;
$$;

-- 4. RPC: cada clube (ou super admin) pode convidar/vincular gestor por e-mail
create or replace function public.invite_or_link_club_manager(
  p_club_id uuid,
  p_email text,
  p_nome text default null,
  p_nick text default null,
  p_role text default 'gestor'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_nome_input text := nullif(btrim(coalesce(p_nome, '')), '');
  v_nick_input text := nullif(btrim(coalesce(p_nick, '')), '');
  v_role text := case when p_role = 'socio_gestor' then 'socio_gestor' else 'gestor' end;
  v_is_super boolean := public.is_super_admin();
  v_club_exists boolean := false;
  v_auth_user_id uuid;
  v_auth_meta_nome text;
  v_auth_meta_nick text;
  v_existing_profile public.profiles%rowtype;
  v_pending_other_club uuid;
  v_final_nome text;
  v_final_nick text;
begin
  if p_club_id is null then
    raise exception 'Clube inválido.';
  end if;

  if not (v_is_super or public.can_access_club(p_club_id)) then
    raise exception 'Você não tem permissão para convidar gestores para este clube.';
  end if;

  select exists(select 1 from public.clubs where id = p_club_id) into v_club_exists;
  if not v_club_exists then
    raise exception 'Clube não encontrado.';
  end if;

  if v_email = '' or position('@' in v_email) <= 1 then
    raise exception 'Informe um endereço de e-mail válido.';
  end if;

  select id,
         nullif(btrim(coalesce(raw_user_meta_data->>'nome', '')), ''),
         nullif(btrim(coalesce(raw_user_meta_data->>'nick', '')), '')
    into v_auth_user_id, v_auth_meta_nome, v_auth_meta_nick
    from auth.users
   where lower(email) = v_email
   limit 1;

  if v_auth_user_id is not null then
    select * into v_existing_profile from public.profiles where id = v_auth_user_id;

    if v_existing_profile.is_super_admin and not v_is_super then
      raise exception 'Não é possível alterar o vínculo do administrador geral.';
    end if;

    if v_existing_profile.club_id is not null
       and v_existing_profile.club_id <> p_club_id
       and not v_is_super then
      raise exception 'Este e-mail já está vinculado a outro clube. Caso precise transferir, fale com o administrador geral.';
    end if;

    v_final_nome := coalesce(
      v_nome_input,
      nullif(btrim(coalesce(v_existing_profile.nome, '')), ''),
      v_auth_meta_nome,
      split_part(v_email, '@', 1)
    );
    v_final_nick := coalesce(
      v_nick_input,
      nullif(btrim(coalesce(v_existing_profile.nick, '')), ''),
      v_auth_meta_nick
    );

    insert into public.club_invitations (
      club_id, email, nome, nick, role, created_by, accepted_at, accepted_by
    )
    values (
      p_club_id, v_email, v_final_nome, v_final_nick, v_role, auth.uid(), now(), v_auth_user_id
    )
    on conflict (email) do update
      set club_id = excluded.club_id,
          nome = excluded.nome,
          nick = excluded.nick,
          role = excluded.role,
          created_by = excluded.created_by,
          accepted_at = now(),
          accepted_by = v_auth_user_id;

    insert into public.profiles (id, club_id, email, nome, nick, role, ativo)
    values (v_auth_user_id, p_club_id, v_email, v_final_nome, v_final_nick, v_role, true)
    on conflict (id) do update
      set club_id = excluded.club_id,
          email = excluded.email,
          nome = excluded.nome,
          nick = coalesce(excluded.nick, public.profiles.nick),
          role = excluded.role,
          ativo = true;

    return jsonb_build_object(
      'linked', true,
      'email', v_email,
      'nome', v_final_nome,
      'nick', v_final_nick,
      'role', v_role
    );
  end if;

  select club_id
    into v_pending_other_club
    from public.club_invitations
   where lower(email) = v_email
     and accepted_at is null
     and club_id <> p_club_id
   limit 1;

  if v_pending_other_club is not null and not v_is_super then
    raise exception 'Este e-mail já possui um convite pendente em outro clube.';
  end if;

  v_final_nome := coalesce(v_nome_input, split_part(v_email, '@', 1));
  v_final_nick := v_nick_input;

  insert into public.club_invitations (
    club_id, email, nome, nick, role, created_by, accepted_at, accepted_by
  )
  values (
    p_club_id, v_email, v_final_nome, v_final_nick, v_role, auth.uid(), null, null
  )
  on conflict (email) do update
    set club_id = excluded.club_id,
        nome = excluded.nome,
        nick = excluded.nick,
        role = excluded.role,
        created_by = excluded.created_by,
        accepted_at = null,
        accepted_by = null;

  return jsonb_build_object(
    'linked', false,
    'email', v_email,
    'nome', v_final_nome,
    'nick', v_final_nick,
    'role', v_role
  );
end;
$$;

revoke execute on function public.invite_or_link_club_manager(uuid, text, text, text, text) from public, anon;
grant execute on function public.invite_or_link_club_manager(uuid, text, text, text, text) to authenticated, service_role;

-- 5. RPCs seguras para bloquear/reativar ou desvincular gestor do clube
create or replace function public.toggle_club_manager_status(
  p_profile_id uuid,
  p_ativo boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.profiles%rowtype;
begin
  if p_profile_id is null or p_profile_id = auth.uid() then
    raise exception 'Não é possível alterar o status da sua própria conta.';
  end if;

  select * into v_target from public.profiles where id = p_profile_id;
  if not found then
    raise exception 'Gestor não encontrado.';
  end if;

  if v_target.is_super_admin then
    raise exception 'Não é possível alterar o status do administrador geral.';
  end if;

  if not (
    public.is_super_admin()
    or (public.is_active_manager() and v_target.club_id = public.current_user_club_id())
  ) then
    raise exception 'Você não tem permissão para gerenciar este gestor.';
  end if;

  update public.profiles
     set ativo = coalesce(p_ativo, false)
   where id = p_profile_id;

  return jsonb_build_object('ok', true, 'id', p_profile_id, 'ativo', coalesce(p_ativo, false));
end;
$$;

revoke execute on function public.toggle_club_manager_status(uuid, boolean) from public, anon;
grant execute on function public.toggle_club_manager_status(uuid, boolean) to authenticated, service_role;

create or replace function public.unlink_club_manager(
  p_profile_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.profiles%rowtype;
begin
  if p_profile_id is null or p_profile_id = auth.uid() then
    raise exception 'Não é possível desvincular sua própria conta do clube.';
  end if;

  select * into v_target from public.profiles where id = p_profile_id;
  if not found then
    raise exception 'Gestor não encontrado.';
  end if;

  if v_target.is_super_admin then
    raise exception 'Não é possível desvincular o administrador geral.';
  end if;

  if not (
    public.is_super_admin()
    or (public.is_active_manager() and v_target.club_id = public.current_user_club_id())
  ) then
    raise exception 'Você não tem permissão para desvincular este gestor.';
  end if;

  update public.profiles
     set club_id = null,
         ativo = false
   where id = p_profile_id;

  delete from public.club_invitations
   where accepted_by = p_profile_id
      or (lower(email) = lower(coalesce(v_target.email, '')) and club_id = v_target.club_id);

  return jsonb_build_object('ok', true, 'id', p_profile_id);
end;
$$;

revoke execute on function public.unlink_club_manager(uuid) from public, anon;
grant execute on function public.unlink_club_manager(uuid) to authenticated, service_role;
