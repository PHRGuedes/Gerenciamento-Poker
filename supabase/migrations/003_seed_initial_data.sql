-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 003: Carga inicial idempotente (configuração, modelos de mesa e jogadores)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Configuração oficial do Clube do Ph
-- -----------------------------------------------------------------------------
insert into public.club_settings (
  id,
  nome_clube,
  id_suprema,
  plataforma,
  chave_pix,
  rake_padrao_percent,
  cucurucho_padrao,
  divisao_socios_definida,
  divisao_socios_json
)
values (
  1,
  'Clube do Ph',
  '66724',
  'Suprema',
  '039.678.821.10',
  5.00,
  3.00,
  false,
  '[]'::jsonb
)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Modelos de mesa padrão (Cash Game)
-- -----------------------------------------------------------------------------
insert into public.table_templates (
  nome_modelo,
  modalidade,
  tipo_jogo,
  blinds_ou_buyin,
  cucurucho_valor,
  rake_percent
)
values
  ('Padrão Texas 0,50/1', 'Texas Hold''em', 'Cash Game', '0,50/1,00', 3.00, 5.00),
  ('Padrão Omaha 0,50/1', 'Omaha', 'Cash Game', '0,50/1,00', 3.00, 5.00)
on conflict (nome_modelo) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Cadastros iniciais de gestores e jogadores (saldo_atual = 0, limite_fiado = 0)
-- -----------------------------------------------------------------------------
insert into public.players (
  nome,
  nick,
  id_suprema,
  telefone,
  funcao,
  limite_fiado,
  saldo_atual,
  ativo
)
values
  ('Pedro Henrique',   'beiyashii',    '1636129', '64 9 9301 2173', 'gestor',       0.00, 0.00, true),
  ('Pedro',            'Plebeu louco', '320120',  '64 9 9229 6243', 'socio_gestor', 0.00, 0.00, true),
  ('Enoque',           'Enoquemotors', '1775911', '64 9 9973 3842', 'jogador',      0.00, 0.00, true),
  ('Eduardo Carvalho', 'eduardogaren', '1476678', '64 9 9344 5036', 'jogador',      0.00, 0.00, true),
  ('Nonato',           'NonatoShow',   '1845791', '64 9 9669 1988', 'jogador',      0.00, 0.00, true),
  ('João',             'jgdosape777',  '1818055', '32 9 9815 8129', 'jogador',      0.00, 0.00, true),
  ('Álvaro',           'Galegote',     '1639068', '61 9 8167 2048', 'jogador',      0.00, 0.00, true),
  ('Lusney',           'Lord Loose',   '1423592', '21 9 6954 2259', 'jogador',      0.00, 0.00, true),
  ('Matheus',          'Medcwzinho',   '1830173', '64 9 9937 4769', 'jogador',      0.00, 0.00, true)
on conflict (id_suprema) do nothing;

commit;
