-- =============================================================================
-- Teste de Isolamento Multi-Tenant (RLS e RPCs)
-- Executa integralmente dentro de BEGIN ... ROLLBACK sem persistir dados.
-- Pré-requisito: migrations 001 a 024 aplicadas no banco.
-- =============================================================================

begin;

do $$
declare
  v_club_a uuid := gen_random_uuid();
  v_club_b uuid := gen_random_uuid();
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();

  v_player_a uuid := gen_random_uuid();
  v_player_b uuid := gen_random_uuid();
  v_tpl_b uuid := gen_random_uuid();
  v_table_b uuid := gen_random_uuid();
  v_expense_b uuid := gen_random_uuid();
  v_withdrawal_b uuid := gen_random_uuid();
  v_invite_b uuid := gen_random_uuid();
  v_reconciliation_b uuid := gen_random_uuid();
  v_tx_fiado_b uuid;
  v_tx_cashout_b uuid;

  v_count bigint;
  v_affected bigint;
  v_failed boolean;
begin
  -- ---------------------------------------------------------------------------
  -- 1. Massa de teste isolada: 2 clubes, 2 gestores comuns e dados no Clube B
  -- ---------------------------------------------------------------------------
  insert into public.clubs (id, slug, nome, ativo)
  values
    (v_club_a, 'rls-test-club-a-' || left(v_club_a::text, 8), 'Clube RLS A', true),
    (v_club_b, 'rls-test-club-b-' || left(v_club_b::text, 8), 'Clube RLS B', true);

  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at
  )
  values
    (v_user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'gestor.a.' || left(v_user_a::text, 8) || '@teste.local', 'hash', now(), now(), now()),
    (v_user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'gestor.b.' || left(v_user_b::text, 8) || '@teste.local', 'hash', now(), now(), now());

  insert into public.profiles (id, club_id, email, nome, nick, role, is_super_admin, ativo)
  values
    (v_user_a, v_club_a, 'gestor.a@teste.local', 'Gestor A', 'GestorA', 'gestor', false, true),
    (v_user_b, v_club_b, 'gestor.b@teste.local', 'Gestor B', 'GestorB', 'gestor', false, true)
  on conflict (id) do update
    set club_id = excluded.club_id,
        role = excluded.role,
        is_super_admin = false,
        ativo = true;

  insert into public.players (id, club_id, nome, nick, id_suprema, saldo_atual, ativo)
  values
    (v_player_a, v_club_a, 'Jogador A', 'JogA', 'SUP-RLS-001', 0, true),
    (v_player_b, v_club_b, 'Jogador B', 'JogB', 'SUP-RLS-001', -100, true);

  insert into public.table_templates (id, club_id, nome_modelo, modalidade, tipo_jogo, blinds_ou_buyin)
  values (v_tpl_b, v_club_b, 'Modelo Clube B', 'Texas Hold''em', 'Cash Game', '1/2');

  insert into public.poker_tables (id, club_id, template_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin, status)
  values (v_table_b, v_club_b, v_tpl_b, 'Mesa B', 'Texas Hold''em', 'Cash Game', '1/2', 'aberta');

  insert into public.expenses (id, club_id, descricao, categoria, valor, paga)
  values (v_expense_b, v_club_b, 'Despesa B', 'outros', 50, true);

  insert into public.partner_withdrawals (id, club_id, nome_socio, valor, tipo_retirada)
  values (v_withdrawal_b, v_club_b, 'Socio B', 100, 'socio');

  insert into public.club_invitations (id, club_id, email, nome, role)
  values (v_invite_b, v_club_b, 'convite.b.' || left(v_invite_b::text, 8) || '@teste.local', 'Convidado B', 'gestor');

  insert into public.bank_reconciliations (id, club_id, saldo_banco_informado, caixa_calculado, diferenca, reconciled_by)
  values (v_reconciliation_b, v_club_b, 500, 500, 0, v_user_b);

  insert into public.transactions (
    club_id, player_id, tipo, valor, status_pagamento, status_saque, created_by
  )
  values (v_club_b, v_player_b, 'buyin_fiado', 100, 'pendente', 'nao_aplicavel', v_user_b)
  returning id into v_tx_fiado_b;

  insert into public.transactions (
    club_id, player_id, tipo, valor, valor_saque_pix, status_pagamento, status_saque, created_by
  )
  values (v_club_b, v_player_b, 'cashout', 80, 80, 'nao_aplicavel', 'pendente', v_user_b)
  returning id into v_tx_cashout_b;

  insert into public.transaction_audit_logs (
    club_id, transaction_id, player_id, acao, dados_anteriores, performed_by
  )
  values (v_club_b, v_tx_fiado_b, v_player_b, 'edicao', '{"valor":100}'::jsonb, v_user_b);

  -- ---------------------------------------------------------------------------
  -- 2. Autentica como Gestor A (role authenticated)
  -- ---------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_user_a, 'role', 'authenticated')::text,
    true
  );
  set local role authenticated;

  -- 2.1 SELECT cross-tenant deve retornar 0 linhas em todas as tabelas
  select count(*) into v_count from public.players where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu players do Clube B (%s)', v_count);

  select count(*) into v_count from public.transactions where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu transactions do Clube B (%s)', v_count);

  select count(*) into v_count from public.poker_tables where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu poker_tables do Clube B (%s)', v_count);

  select count(*) into v_count from public.table_templates where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu table_templates do Clube B (%s)', v_count);

  select count(*) into v_count from public.expenses where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu expenses do Clube B (%s)', v_count);

  select count(*) into v_count from public.partner_withdrawals where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu partner_withdrawals do Clube B (%s)', v_count);

  select count(*) into v_count from public.profiles where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu profiles do Clube B (%s)', v_count);

  select count(*) into v_count from public.club_invitations where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu club_invitations do Clube B (%s)', v_count);

  select count(*) into v_count from public.transaction_audit_logs where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu transaction_audit_logs do Clube B (%s)', v_count);

  select count(*) into v_count from public.club_audit_logs where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu club_audit_logs do Clube B (%s)', v_count);

  select count(*) into v_count from public.bank_reconciliations where club_id = v_club_b;
  assert v_count = 0, format('Gestor A leu bank_reconciliations do Clube B (%s)', v_count);

  -- 2.2 INSERT cross-tenant deve falhar com erro de RLS
  v_failed := false;
  begin
    insert into public.players (club_id, nome, nick) values (v_club_b, 'Invasor', 'Inv');
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Gestor A conseguiu inserir em players do Clube B';

  v_failed := false;
  begin
    insert into public.transactions (club_id, player_id, tipo, valor) values (v_club_b, v_player_b, 'buyin_pix', 10);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Gestor A conseguiu inserir em transactions do Clube B';

  v_failed := false;
  begin
    insert into public.poker_tables (club_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin)
    values (v_club_b, 'Mesa Inv', 'Holdem', 'Cash', '1/2');
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Gestor A conseguiu inserir em poker_tables do Clube B';

  v_failed := false;
  begin
    insert into public.expenses (club_id, descricao, categoria, valor)
    values (v_club_b, 'Despesa Inv', 'outros', 10);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Gestor A conseguiu inserir em expenses do Clube B';

  v_failed := false;
  begin
    insert into public.partner_withdrawals (club_id, nome_socio, valor)
    values (v_club_b, 'Socio Inv', 10);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Gestor A conseguiu inserir em partner_withdrawals do Clube B';

  v_failed := false;
  begin
    insert into public.club_invitations (club_id, email, nome)
    values (v_club_b, 'inv@teste.local', 'Inv');
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Gestor A conseguiu inserir em club_invitations do Clube B';

  v_failed := false;
  begin
    insert into public.bank_reconciliations (club_id, saldo_banco_informado, caixa_calculado, diferenca)
    values (v_club_b, 100, 100, 0);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Gestor A conseguiu inserir em bank_reconciliations do Clube B';

  -- 2.3 UPDATE e DELETE cross-tenant não devem afetar nenhuma linha do Clube B
  update public.players set nome = 'Hack' where id = v_player_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A alterou player do Clube B';

  update public.transactions set valor = 9999 where id = v_tx_fiado_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A alterou transaction do Clube B';

  update public.poker_tables set rake_gerado = 9999 where id = v_table_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A alterou poker_tables do Clube B';

  update public.expenses set valor = 9999 where id = v_expense_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A alterou expense do Clube B';

  update public.partner_withdrawals set valor = 9999 where id = v_withdrawal_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A alterou partner_withdrawals do Clube B';

  delete from public.transactions where id = v_tx_fiado_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A excluiu transaction do Clube B';

  delete from public.table_templates where id = v_tpl_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A excluiu table_template do Clube B';

  delete from public.expenses where id = v_expense_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A excluiu expense do Clube B';

  delete from public.partner_withdrawals where id = v_withdrawal_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A excluiu partner_withdrawal do Clube B';

  delete from public.club_invitations where id = v_invite_b;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'Gestor A excluiu club_invitation do Clube B';

  -- 2.4 Gestor A não pode virar super admin nem trocar de clube em profiles
  update public.profiles set is_super_admin = true where id = v_user_a;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'CRÍTICO: Gestor A promoveu a si mesmo para is_super_admin';

  update public.profiles set club_id = v_club_b where id = v_user_a;
  get diagnostics v_affected = row_count;
  assert v_affected = 0, 'CRÍTICO: Gestor A trocou seu próprio club_id';

  -- 2.5 RPCs financeiras falham ao receber IDs do Clube B
  v_failed := false;
  begin
    perform public.registrar_movimentacao(v_player_b, 'buyin_pix', 50);
  exception when others then v_failed := true;
  end;
  assert v_failed, 'Gestor A executou registrar_movimentacao no Clube B';

  v_failed := false;
  begin
    perform public.editar_movimentacao(v_tx_fiado_b, v_player_b, 'buyin_fiado', 120, 0, true, null, true, v_club_b);
  exception when others then v_failed := true;
  end;
  assert v_failed, 'Gestor A executou editar_movimentacao no Clube B';

  v_failed := false;
  begin
    perform public.excluir_movimentacao(v_tx_fiado_b, v_club_b);
  exception when others then v_failed := true;
  end;
  assert v_failed, 'Gestor A executou excluir_movimentacao no Clube B';

  v_failed := false;
  begin
    perform public.confirmar_saque_pix(v_tx_cashout_b, v_club_b);
  exception when others then v_failed := true;
  end;
  assert v_failed, 'Gestor A executou confirmar_saque_pix no Clube B';

  v_failed := false;
  begin
    perform public.marcar_entrada_paga(v_tx_fiado_b, 'pix', v_club_b);
  exception when others then v_failed := true;
  end;
  assert v_failed, 'Gestor A executou marcar_entrada_paga no Clube B';

  -- ---------------------------------------------------------------------------
  -- 3. Role anon não executa nenhuma RPC financeira
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}'::text, true);
  set local role anon;

  v_failed := false;
  begin
    perform public.registrar_movimentacao(v_player_a, 'buyin_pix', 50);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Role anon executou registrar_movimentacao';

  v_failed := false;
  begin
    perform public.editar_movimentacao(v_tx_fiado_b, v_player_b, 'buyin_pix', 50);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Role anon executou editar_movimentacao';

  v_failed := false;
  begin
    perform public.excluir_movimentacao(v_tx_fiado_b, v_club_b);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Role anon executou excluir_movimentacao';

  v_failed := false;
  begin
    perform public.confirmar_saque_pix(v_tx_cashout_b, v_club_b);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Role anon executou confirmar_saque_pix';

  v_failed := false;
  begin
    perform public.marcar_entrada_paga(v_tx_fiado_b, 'pix', v_club_b);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Role anon executou marcar_entrada_paga';

  v_failed := false;
  begin
    perform public.recalcular_jogador(v_player_a);
  exception when insufficient_privilege then v_failed := true;
  end;
  assert v_failed, 'Role anon executou recalcular_jogador';

  -- ---------------------------------------------------------------------------
  -- 4. Clube desativado (ativo = false) bloqueia acesso no nível de RLS
  -- ---------------------------------------------------------------------------
  reset role;
  update public.clubs set ativo = false where id = v_club_a;

  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_user_a, 'role', 'authenticated')::text,
    true
  );
  set local role authenticated;

  select count(*) into v_count from public.players where club_id = v_club_a;
  assert v_count = 0, 'Gestor A ainda leu dados após clube ser desativado (ativo = false)';

  v_failed := false;
  begin
    perform public.registrar_movimentacao(v_player_a, 'buyin_pix', 100);
  exception when others then v_failed := true;
  end;
  assert v_failed, 'Gestor A executou RPC após clube ser desativado';

  reset role;
  raise notice 'Todos os testes de isolamento multi-tenant (RLS e RPCs) passaram com sucesso.';
end $$;

rollback;
