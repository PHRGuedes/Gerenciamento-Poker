-- =============================================================================
-- Seed exclusivo para ambientes de desenvolvimento / demonstração (DEV/DEMO)
-- NÃO executar em instâncias comerciais de produção de clientes.
-- Pré-requisito: migrations estruturais aplicadas.
-- =============================================================================

do $$
declare
  v_demo_club_id uuid;
  v_p1 uuid := gen_random_uuid();
  v_p2 uuid := gen_random_uuid();
  v_tpl1 uuid := gen_random_uuid();
begin
  if exists (select 1 from public.clubs where slug = 'clube-demo-dev') then
    return;
  end if;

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
    plano,
    ativo
  )
  values (
    'clube-demo-dev',
    'Clube Demo (DEV)',
    '00001',
    'Suprema',
    'hibrida',
    'pix.demo@exemplo.local',
    'emerald',
    5.00,
    3.00,
    'completo',
    true
  )
  returning id into v_demo_club_id;

  insert into public.players (id, club_id, nome, nick, id_suprema, telefone, funcao, saldo_atual, ativo)
  values
    (v_p1, v_demo_club_id, 'Jogador Exemplo 1', 'DemoPlayer1', 'DEV-0001', null, 'jogador', 0, true),
    (v_p2, v_demo_club_id, 'Jogador Exemplo 2', 'DemoPlayer2', 'DEV-0002', null, 'jogador', 0, true);

  insert into public.table_templates (id, club_id, nome_modelo, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent)
  values
    (v_tpl1, v_demo_club_id, 'Demo NLH 1/2', 'Texas Hold''em', 'Cash Game', '1,00/2,00', 3.00, 5.00);
end $$;
