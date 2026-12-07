-- =============================================================================
-- Migration 015: Clube de Demonstração (Clube Royale Demo) com dados fictícios
-- Idempotente: só insere se slug = 'clube-royale-demo' ainda não existir.
-- =============================================================================

do $$
declare
  v_demo_club_id uuid;
  v_admin_id uuid;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_now timestamptz := now();

  v_p1 uuid := gen_random_uuid();
  v_p2 uuid := gen_random_uuid();
  v_p3 uuid := gen_random_uuid();
  v_p4 uuid := gen_random_uuid();
  v_p5 uuid := gen_random_uuid();
  v_p6 uuid := gen_random_uuid();
  v_p7 uuid := gen_random_uuid();
  v_p8 uuid := gen_random_uuid();

  v_tpl1 uuid := gen_random_uuid();
  v_tpl2 uuid := gen_random_uuid();
  v_tpl3 uuid := gen_random_uuid();
  v_tpl4 uuid := gen_random_uuid();
begin
  if exists (select 1 from public.clubs where slug = 'clube-royale-demo') then
    return;
  end if;

  select id
    into v_admin_id
    from public.profiles
   where is_super_admin = true
   order by created_at asc
   limit 1;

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
  values (
    'clube-royale-demo',
    'Clube Royale (Demo)',
    '99881',
    'Suprema',
    'hibrida',
    'financeiro@cluberoyale.demo',
    'amber',
    5.00,
    3.00,
    true,
    '[{"nome":"Lucas Andrade (Demo)","percentual":50},{"nome":"Rafael Costa (Demo)","percentual":50}]'::jsonb,
    '{"bar":true,"fiado":true,"mesas":true,"dealers":true,"torneios":true,"financeiro":true}'::jsonb,
    'completo',
    true
  )
  returning id into v_demo_club_id;

  -- Jogadores fictícios
  insert into public.players (id, club_id, nome, nick, id_suprema, telefone, funcao, limite_fiado, saldo_atual, ativo, observacoes)
  values
    (v_p1, v_demo_club_id, 'Bruno Mendes', 'BMendesAA', '990001', '11991000001', 'jogador', 500, 0, true, 'Regular de NLH 1/2 (dados fictícios)'),
    (v_p2, v_demo_club_id, 'Camila Duarte', 'CamiDuarte', '990002', '11991000002', 'jogador', 400, 0, true, 'Joga somente via Pix'),
    (v_p3, v_demo_club_id, 'Thiago Oliveira', 'TugaPro', '990003', '11991000003', 'jogador', 600, 0, true, 'Fiado autorizado até R$ 600'),
    (v_p4, v_demo_club_id, 'Marcelo Rocha', 'Maverick99', '990004', '11991000004', 'jogador', 300, 0, true, 'Prefere PLO5'),
    (v_p5, v_demo_club_id, 'Fernanda Lima', 'FerLima', '990005', '11991000005', 'jogador', 500, 0, true, null),
    (v_p6, v_demo_club_id, 'Diego Ferreira', 'DiegaoSP', '990006', '11991000006', 'jogador', 800, 0, true, 'VIP do clube físico e online'),
    (v_p7, v_demo_club_id, 'Rafael Torres', 'RafaAllIn', '990007', '11991000007', 'jogador', 300, 0, true, null),
    (v_p8, v_demo_club_id, 'Gustavo Nunes', 'GugaBluff', '990008', '11991000008', 'jogador', 200, 0, false, 'Bloqueado para demonstração de filtro');

  -- Movimentações cronológicas coerentes
  insert into public.transactions (
    club_id, player_id, tipo, valor, valor_abatido_fiado, valor_saque_pix,
    status_saque, status_pagamento, valor_pago_inicial, valor_pago_ou_abatido,
    valor_recebido_pix, marcado_pago_direto, gerar_saque_pix, metodo_quitacao_card,
    observacoes, created_by, paid_by, paid_at, pagamento_confirmado_at, pagamento_confirmado_by, created_at
  )
  values
    -- Há 3 dias: Buy-ins Pix + 1 fiado já quitado + 1 saque pago
    (v_demo_club_id, v_p1, 'buyin_pix', 800, 0, 0, 'nao_aplicavel', 'pago', 800, 800, 800, true, true, 'pix', 'Entrada inicial NLH', v_admin_id, null, null, v_now - interval '3 days', v_admin_id, v_now - interval '3 days'),
    (v_demo_club_id, v_p2, 'buyin_pix', 600, 0, 0, 'nao_aplicavel', 'pago', 600, 600, 600, true, true, 'pix', 'Entrada Cash Game', v_admin_id, null, null, v_now - interval '3 days', v_admin_id, v_now - interval '3 days' + interval '20 minutes'),
    (v_demo_club_id, v_p1, 'cashout', 420, 0, 420, 'pago', 'nao_aplicavel', 0, 0, 0, false, true, null, 'Saque via Pix pago na hora', v_admin_id, v_admin_id, v_now - interval '2 days 20 hours', null, null, v_now - interval '2 days 21 hours'),

    -- Há 2 dias: Fiado quitado no card direto + fiado de DiegaoSP que será abatido no saque
    (v_demo_club_id, v_p5, 'buyin_fiado', 150, 0, 0, 'nao_aplicavel', 'pago', 0, 150, 150, true, true, 'pix', 'Quitado no card via Pix', v_admin_id, null, null, v_now - interval '1 day 20 hours', v_admin_id, v_now - interval '2 days'),
    (v_demo_club_id, v_p6, 'buyin_fiado', 200, 0, 0, 'nao_aplicavel', 'pendente', 0, 0, 0, false, true, null, 'Rebuy na mesa PLO5', v_admin_id, null, null, null, null, v_now - interval '2 days' + interval '30 minutes'),
    (v_demo_club_id, v_p3, 'buyin_fiado', 250, 0, 0, 'nao_aplicavel', 'pendente', 0, 0, 0, false, true, null, 'Fiado aberto para cobrança', v_admin_id, null, null, null, null, v_now - interval '1 day 18 hours'),

    -- Há 1 dia: Buy-in Pix + Fiado quitado via pagamento_fiado + Fiado parcial
    (v_demo_club_id, v_p2, 'buyin_pix', 450, 0, 0, 'nao_aplicavel', 'pago', 450, 450, 450, true, true, 'pix', null, v_admin_id, null, null, v_now - interval '1 day 12 hours', v_admin_id, v_now - interval '1 day 12 hours'),
    (v_demo_club_id, v_p5, 'buyin_fiado', 200, 0, 0, 'nao_aplicavel', 'pendente', 0, 0, 0, false, true, null, 'Entrada segunda sessão', v_admin_id, null, null, null, null, v_now - interval '1 day 10 hours'),
    (v_demo_club_id, v_p4, 'buyin_fiado', 200, 0, 0, 'nao_aplicavel', 'pendente', 80, 80, 80, false, true, null, 'Pagou R$ 80 no Pix e deixou R$ 120 fiado', v_admin_id, null, null, null, null, v_now - interval '1 day 6 hours'),
    (v_demo_club_id, v_p6, 'buyin_pix', 350, 0, 0, 'nao_aplicavel', 'pago', 350, 350, 350, true, true, 'pix', null, v_admin_id, null, null, v_now - interval '1 day 4 hours', v_admin_id, v_now - interval '1 day 4 hours'),

    -- Hoje (movimentação do dia): Buy-ins Pix, Quitação de fiado, Novo fiado e 2 Saques pendentes
    (v_demo_club_id, v_p2, 'buyin_pix', 400, 0, 0, 'nao_aplicavel', 'pago', 400, 400, 400, true, true, 'pix', 'Sessão de hoje', v_admin_id, null, null, v_now - interval '4 hours', v_admin_id, v_now - interval '4 hours'),
    (v_demo_club_id, v_p5, 'pagamento_fiado', 200, 0, 0, 'nao_aplicavel', 'nao_aplicavel', 0, 0, 200, false, true, null, 'Quitação integral via Pix hoje', v_admin_id, null, null, v_now - interval '3 hours', v_admin_id, v_now - interval '3 hours'),
    (v_demo_club_id, v_p1, 'buyin_pix', 250, 0, 0, 'nao_aplicavel', 'pago', 250, 250, 250, true, true, 'pix', null, v_admin_id, null, null, v_now - interval '2 hours 30 minutes', v_admin_id, v_now - interval '2 hours 30 minutes'),
    (v_demo_club_id, v_p7, 'buyin_fiado', 150, 0, 0, 'nao_aplicavel', 'pendente', 0, 0, 0, false, true, null, 'Buy-in fiado hoje', v_admin_id, null, null, null, null, v_now - interval '2 hours'),
    (v_demo_club_id, v_p6, 'cashout', 500, 0, 500, 'pendente', 'nao_aplicavel', 0, 0, 0, false, true, null, 'Abate R$ 200 do fiado e resta R$ 300 Pix', v_admin_id, null, null, null, null, v_now - interval '1 hour 15 minutes'),
    (v_demo_club_id, v_p1, 'cashout', 250, 0, 250, 'pendente', 'nao_aplicavel', 0, 0, 0, false, true, null, 'Aguardando envio do Pix', v_admin_id, null, null, null, null, v_now - interval '35 minutes');

  -- Recalcula matematicamente cada jogador pela função oficial do sistema
  perform public.recalcular_jogador(v_p1);
  perform public.recalcular_jogador(v_p2);
  perform public.recalcular_jogador(v_p3);
  perform public.recalcular_jogador(v_p4);
  perform public.recalcular_jogador(v_p5);
  perform public.recalcular_jogador(v_p6);
  perform public.recalcular_jogador(v_p7);
  perform public.recalcular_jogador(v_p8);

  -- Modelos de mesa
  insert into public.table_templates (id, club_id, nome_modelo, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, observacoes)
  values
    (v_tpl1, v_demo_club_id, 'Royale NLH 1/2 (Demo)', 'Texas Hold''em', 'Cash Game', '1,00/2,00', 3.00, 5.00, 'Mesa principal do clube'),
    (v_tpl2, v_demo_club_id, 'Royale PLO5 2/5 (Demo)', 'Omaha', 'Cash Game', '2,00/5,00', 5.00, 5.00, 'Mesa high stakes'),
    (v_tpl3, v_demo_club_id, 'Royale NLH Micro (Demo)', 'Texas Hold''em', 'Cash Game', '0,50/1,00', 2.00, 5.00, 'Mesa recreativa'),
    (v_tpl4, v_demo_club_id, 'Royale Turbo PKO (Demo)', 'Texas Hold''em', 'MTT', '50,00', 0.00, 10.00, 'Torneio diário noturno');

  -- Mesas abertas e encerradas
  insert into public.poker_tables (
    club_id, template_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin,
    cucurucho_valor, rake_percent, status, rake_gerado,
    observacoes_abertura, observacoes_fechamento, opened_by, closed_by, opened_at, closed_at
  )
  values
    -- 2 mesas abertas agora
    (v_demo_club_id, v_tpl1, 'Mesa VIP #01 - NLH 1/2', 'Texas Hold''em', 'Cash Game', '1,00/2,00', 3.00, 5.00, 'aberta', 0, 'Mesa cheia (9/9 jogadores)', null, v_admin_id, null, v_now - interval '2 hours 40 minutes', null),
    (v_demo_club_id, v_tpl2, 'Mesa High #02 - PLO5 2/5', 'Omaha', 'Cash Game', '2,00/5,00', 5.00, 5.00, 'aberta', 0, 'Ação garantida', null, v_admin_id, null, v_now - interval '1 hour 10 minutes', null),

    -- 5 mesas encerradas (incluindo 1 hoje)
    (v_demo_club_id, v_tpl1, 'Mesa Principal #101', 'Texas Hold''em', 'Cash Game', '1,00/2,00', 3.00, 5.00, 'encerrada', 580.00, null, 'Fechamento normal', v_admin_id, v_admin_id, v_now - interval '3 days 6 hours', v_now - interval '3 days'),
    (v_demo_club_id, v_tpl2, 'Mesa PLO5 #102', 'Omaha', 'Cash Game', '2,00/5,00', 5.00, 5.00, 'encerrada', 690.00, null, 'Ótimo movimento', v_admin_id, v_admin_id, v_now - interval '2 days 7 hours', v_now - interval '2 days'),
    (v_demo_club_id, v_tpl3, 'Mesa Micro #103', 'Texas Hold''em', 'Cash Game', '0,50/1,00', 2.00, 5.00, 'encerrada', 520.00, null, null, v_admin_id, v_admin_id, v_now - interval '1 day 8 hours', v_now - interval '1 day 2 hours'),
    (v_demo_club_id, v_tpl4, 'Torneio PKO Noturno', 'Texas Hold''em', 'MTT', '50,00', 0.00, 10.00, 'encerrada', 470.00, null, '47 entradas', v_admin_id, v_admin_id, v_now - interval '1 day 5 hours', v_now - interval '1 day'),
    (v_demo_club_id, v_tpl1, 'Mesa Matinal #104', 'Texas Hold''em', 'Cash Game', '1,00/2,00', 3.00, 5.00, 'encerrada', 380.00, null, 'Sessão encerrada hoje', v_admin_id, v_admin_id, v_now - interval '5 hours', v_now - interval '1 hour');

  -- Despesas operacionais
  insert into public.expenses (club_id, descricao, categoria, valor, data_despesa, observacoes, created_by, created_at)
  values
    (v_demo_club_id, 'Taxa semanal liga Suprema (Demo)', 'taxa_liga', 280.00, greatest(date_trunc('month', v_today)::date, v_today - 2), 'Custo fixo semanal simulado', v_admin_id, v_now - interval '2 days'),
    (v_demo_club_id, 'Pacote de diamantes clube (Demo)', 'diamantes_suprema', 190.00, greatest(date_trunc('month', v_today)::date, v_today - 1), 'Recarga de diamantes para mesas VIP', v_admin_id, v_now - interval '1 day'),
    (v_demo_club_id, 'Freeroll promocional domingo (Demo)', 'rakeback_promocional', 170.00, v_today, 'Ação de retenção de jogadores', v_admin_id, v_now - interval '3 hours');

  -- Retiradas de sócios
  insert into public.partner_withdrawals (club_id, nome_socio, valor, data_retirada, tipo_retirada, observacoes, created_by, created_at)
  values
    (v_demo_club_id, 'Lucas Andrade (Demo)', 400.00, greatest(date_trunc('month', v_today)::date, v_today - 1), 'socio', 'Adiantamento quinzenal', v_admin_id, v_now - interval '1 day'),
    (v_demo_club_id, 'Rafael Costa (Demo)', 400.00, greatest(date_trunc('month', v_today)::date, v_today - 1), 'socio', 'Adiantamento quinzenal', v_admin_id, v_now - interval '1 day');

  -- Convite pendente de demonstração em Configurações -> Gestores
  insert into public.club_invitations (club_id, email, nome, nick, role, created_by)
  values
    (v_demo_club_id, 'gestor.demo@cluberoyale.exemplo', 'Carlos Eduardo (Demo)', 'CaduGestor', 'gestor', v_admin_id);
end $$;
