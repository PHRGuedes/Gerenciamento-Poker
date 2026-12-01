-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Script Auxiliar 005: Exemplo de vínculo dos gestores iniciais em public.profiles
-- =============================================================================
-- INSTRUÇÕES DE USO:
-- 1. No painel do Supabase, acesse: Authentication > Sign In / Providers > Auth Providers (Email)
--    e DESATIVE "Allow new users to sign up" (auto-cadastro público bloqueado).
-- 2. Acesse: Authentication > Users > clique em "Add user" > "Create new user":
--    - Crie o usuário do gestor principal (Pedro Henrique / beiyashii) marcando "Auto Confirm User".
--    - Crie o usuário do sócio-gestor (Pedro / Plebeu louco) marcando "Auto Confirm User".
-- 3. Copie o User UID (UUID) gerado para cada um em Authentication > Users
--    (ou utilize a Opção B abaixo buscando automaticamente pelo e-mail cadastrado).
-- 4. Descomente UMA das opções abaixo, substitua os valores reais e execute no SQL Editor.
-- =============================================================================

/*
-- -----------------------------------------------------------------------------
-- OPÇÃO A: Vinculando diretamente pelos UUIDs copiados de Authentication > Users
-- -----------------------------------------------------------------------------
insert into public.profiles (id, nome, nick, role, ativo)
values
  (
    '00000000-0000-0000-0000-000000000001', -- Substitua pelo UUID do Pedro Henrique no Supabase Auth
    'Pedro Henrique',
    'beiyashii',
    'gestor',
    true
  ),
  (
    '00000000-0000-0000-0000-000000000002', -- Substitua pelo UUID do Pedro Plebeu no Supabase Auth
    'Pedro',
    'Plebeu louco',
    'socio_gestor',
    true
  )
on conflict (id) do update
set
  nome = excluded.nome,
  nick = excluded.nick,
  role = excluded.role,
  ativo = excluded.ativo;
*/

/*
-- -----------------------------------------------------------------------------
-- OPÇÃO B: Vinculando automaticamente pelo e-mail cadastrado em Authentication > Users
-- -----------------------------------------------------------------------------
insert into public.profiles (id, nome, nick, role, ativo)
select
  u.id,
  m.nome,
  m.nick,
  m.role,
  true
from (
  values
    ('email-do-pedro-henrique@exemplo.com', 'Pedro Henrique', 'beiyashii',    'gestor'),
    ('email-do-pedro-plebeu@exemplo.com',   'Pedro',          'Plebeu louco', 'socio_gestor')
) as m(email, nome, nick, role)
join auth.users u on lower(u.email) = lower(m.email)
on conflict (id) do update
set
  nome = excluded.nome,
  nick = excluded.nick,
  role = excluded.role,
  ativo = excluded.ativo;
*/
