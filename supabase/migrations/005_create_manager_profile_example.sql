-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 005: Vínculo automático (allowlist) dos gestores iniciais em public.profiles
-- =============================================================================
-- Assim que os usuários autorizados forem criados em Authentication > Users
-- (Add user > Create new user ou Invite user), o trigger abaixo cria/atualiza
-- automaticamente os respectivos perfis em public.profiles:
--   - ypedrow624@gmail.com            -> Pedro Henrique (beiyashii) | gestor
--   - pedrolucasassisvilela@gmail.com -> Pedro (Plebeu louco)       | socio_gestor
-- Qualquer outro e-mail é ignorado e permanece sem perfil (bloqueado pelo RLS).
-- =============================================================================

begin;

create or replace function public.handle_allowed_manager_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(new.email) = 'ypedrow624@gmail.com' then
    insert into public.profiles (id, nome, nick, role, ativo)
    values (new.id, 'Pedro Henrique', 'beiyashii', 'gestor', true)
    on conflict (id) do update
      set nome = excluded.nome,
          nick = excluded.nick,
          role = excluded.role,
          ativo = excluded.ativo;
  elsif lower(new.email) = 'pedrolucasassisvilela@gmail.com' then
    insert into public.profiles (id, nome, nick, role, ativo)
    values (new.id, 'Pedro', 'Plebeu louco', 'socio_gestor', true)
    on conflict (id) do update
      set nome = excluded.nome,
          nick = excluded.nick,
          role = excluded.role,
          ativo = excluded.ativo;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_allowed_manager_signup() from public, anon, authenticated;

create or replace trigger on_auth_user_created_link_manager
  after insert on auth.users
  for each row
  execute function public.handle_allowed_manager_signup();

-- Caso os usuários já existam em auth.users no momento da execução, vincula na hora
insert into public.profiles (id, nome, nick, role, ativo)
select
  u.id,
  m.nome,
  m.nick,
  m.role,
  true
from (
  values
    ('ypedrow624@gmail.com',            'Pedro Henrique', 'beiyashii',    'gestor'),
    ('pedrolucasassisvilela@gmail.com', 'Pedro',          'Plebeu louco', 'socio_gestor')
) as m(email, nome, nick, role)
join auth.users u on lower(u.email) = lower(m.email)
on conflict (id) do update
  set nome = excluded.nome,
      nick = excluded.nick,
      role = excluded.role,
      ativo = excluded.ativo;

commit;
