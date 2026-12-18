-- =============================================================================
-- Teste de Regressão SQL: registrar_movimentacao, recalcular_jogador e
--                         excluir_movimentacao
-- Execute no SQL Editor do Supabase. O script roda dentro de BEGIN ... ROLLBACK
-- e não persiste nenhum dado de teste no banco.
-- =============================================================================

begin;

do $$
declare
  v_manager_id uuid;
  v_club_id uuid;
  v_player_id uuid;
  v_tx_fiado_1 uuid;
  v_tx_fiado_2 uuid;
  v_tx_cashout_no_deduct uuid;
  v_tx_cashout_deduct uuid;
  v_saldo numeric(12,2);
  v_status_1 text;
  v_status_2 text;
begin
  select id, club_id
    into v_manager_id, v_club_id
    from public.profiles
   where ativo = true
     and club_id is not null
     and role in ('gestor', 'socio_gestor')
   limit 1;

  if v_manager_id is null then
    raise exception 'Nenhum gestor ativo encontrado para executar o teste.';
  end if;

  -- Simula sessão autenticada do gestor para validar RLS e auth.uid()
  perform set_config('request.jwt.claim.sub', v_manager_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_manager_id, 'role', 'authenticated')::text,
    true
  );

  insert into public.players (club_id, nome, nick, saldo_atual, ativo)
  values (v_club_id, 'Jogador Teste Regressao', 'RegressaoTest', 0, true)
  returning id into v_player_id;

  -- 1. buyin_pix não altera saldo_atual
  perform public.registrar_movimentacao(v_player_id, 'buyin_pix', 250, 'Teste Pix');
  select saldo_atual into v_saldo from public.players where id = v_player_id;
  assert v_saldo = 0, format('Esperado saldo 0 após buyin_pix, obtido %s', v_saldo);

  -- 2. buyin_fiado com pagamento parcial (300 total, 100 pago -> -200 saldo)
  select id into v_tx_fiado_1
    from public.registrar_movimentacao(v_player_id, 'buyin_fiado', 300, 'Fiado 1', 100);
  select saldo_atual into v_saldo from public.players where id = v_player_id;
  assert v_saldo = -200, format('Esperado saldo -200 após fiado parcial, obtido %s', v_saldo);

  -- 3. Segundo fiado sem limite (200 -> saldo -400)
  select id into v_tx_fiado_2
    from public.registrar_movimentacao(v_player_id, 'buyin_fiado', 200, 'Fiado 2', 0);
  select saldo_atual into v_saldo from public.players where id = v_player_id;
  assert v_saldo = -400, format('Esperado saldo -400 após segundo fiado, obtido %s', v_saldo);

  -- 4. Cashout sem abater fiado (p_abater_fiado = false) mantém dívida e gera saque integral
  select * into v_tx_cashout_no_deduct
    from public.registrar_movimentacao(v_player_id, 'cashout', 150, 'Saque sem abater', 0, true, false);
  select saldo_atual into v_saldo from public.players where id = v_player_id;
  assert v_saldo = -400, format('Esperado saldo -400 com p_abater_fiado=false, obtido %s', v_saldo);

  -- 5. pagamento_fiado de 250 quita Fiado 1 (faltavam 200) e abate 50 do Fiado 2 (saldo -150)
  perform public.registrar_movimentacao(v_player_id, 'pagamento_fiado', 250, 'Quitação FIFO');
  select saldo_atual into v_saldo from public.players where id = v_player_id;
  select status_pagamento into v_status_1 from public.transactions where id = v_tx_fiado_1;
  select status_pagamento into v_status_2 from public.transactions where id = v_tx_fiado_2;
  assert v_saldo = -150, format('Esperado saldo -150 após pagamento FIFO, obtido %s', v_saldo);
  assert v_status_1 = 'pago', format('Esperado Fiado 1 pago, obtido %s', v_status_1);
  assert v_status_2 = 'pendente', format('Esperado Fiado 2 pendente, obtido %s', v_status_2);

  -- 6. Cashout abatendo fiado (300 -> abate 150 e gera 150 de saque Pix; Fiado 2 descontado_no_saque)
  select id into v_tx_cashout_deduct
    from public.registrar_movimentacao(v_player_id, 'cashout', 300, 'Saque abatendo', 0, true, true);
  select saldo_atual into v_saldo from public.players where id = v_player_id;
  select status_pagamento into v_status_2 from public.transactions where id = v_tx_fiado_2;
  assert v_saldo = 0, format('Esperado saldo 0 após cashout abatendo, obtido %s', v_saldo);
  assert v_status_2 = 'descontado_no_saque', format('Esperado Fiado 2 descontado_no_saque, obtido %s', v_status_2);

  -- 7. recalcular_jogador mantém estado consistente
  v_saldo := public.recalcular_jogador(v_player_id);
  assert v_saldo = 0, format('Esperado saldo 0 após recalcular_jogador, obtido %s', v_saldo);

  -- 8. excluir_movimentacao remove cashout que abateu e restaura dívida de -150
  perform public.excluir_movimentacao(v_tx_cashout_deduct, v_club_id);
  select saldo_atual into v_saldo from public.players where id = v_player_id;
  select status_pagamento into v_status_2 from public.transactions where id = v_tx_fiado_2;
  assert v_saldo = -150, format('Esperado saldo -150 após exclusão atômica, obtido %s', v_saldo);
  assert v_status_2 = 'pendente', format('Esperado Fiado 2 voltar para pendente, obtido %s', v_status_2);

  raise notice 'Todos os 8 cenários de regressão passaram com sucesso.';
end $$;

rollback;
