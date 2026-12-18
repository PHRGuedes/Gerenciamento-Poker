-- =============================================================================
-- Migration 020: Hardening multi-clube (clubs trigger + p_club_id nas RPCs)
--                e exclusão atômica de lançamentos (excluir_movimentacao)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Proteção de colunas sensíveis em public.clubs
--    Impede que gestores comuns alterem slug, features, plano ou ativo via API;
--    somente Super Admin ativo (ou service_role / SQL Editor) pode alterá-las.
-- -----------------------------------------------------------------------------
create or replace function public.protect_club_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null
     or current_setting('role', true) = 'service_role'
     or public.is_super_admin() then
    return new;
  end if;

  if new.slug is distinct from old.slug
     or new.features is distinct from old.features
     or new.plano is distinct from old.plano
     or new.ativo is distinct from old.ativo then
    raise exception 'Apenas o administrador geral pode alterar slug, plano, módulos (features) ou status ativo do clube.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_clubs_protect_sensitive on public.clubs;

create trigger trg_clubs_protect_sensitive
  before update on public.clubs
  for each row
  execute function public.protect_club_sensitive_columns();

-- -----------------------------------------------------------------------------
-- 2. RPC atômica: excluir_movimentacao
--    Valida acesso e club_id, bloqueia o jogador, exclui o lançamento (disparando
--    a auditoria) e recalcula o saldo na mesma transação do Postgres.
-- -----------------------------------------------------------------------------
create or replace function public.excluir_movimentacao(
  p_transaction_id uuid,
  p_club_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tx record;
  v_deleted_tx public.transactions%rowtype;
begin
  if p_transaction_id is null then
    raise exception 'O identificador da transação (p_transaction_id) é obrigatório.';
  end if;

  select id, club_id, player_id
    into v_tx
    from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception 'Lançamento não encontrado ou já excluído.';
  end if;

  if not public.can_access_club(v_tx.club_id) then
    raise exception 'Sem permissão para excluir lançamentos deste clube.';
  end if;

  if p_club_id is not null and v_tx.club_id <> p_club_id then
    raise exception 'Este lançamento não pertence ao clube ativo selecionado.';
  end if;

  -- Ordem determinística de bloqueio (players -> transactions)
  perform 1
     from public.players
    where id = v_tx.player_id
      for update;

  delete from public.transactions
   where id = p_transaction_id
     and club_id = v_tx.club_id
   returning * into v_deleted_tx;

  if not found then
    raise exception 'Lançamento não encontrado ou já excluído.';
  end if;

  perform public.recalcular_jogador(v_deleted_tx.player_id);

  return jsonb_build_object(
    'deleted_id', v_deleted_tx.id,
    'player_id', v_deleted_tx.player_id,
    'club_id', v_deleted_tx.club_id
  );
end;
$$;

revoke execute on function public.excluir_movimentacao(uuid, uuid) from public, anon;
grant execute on function public.excluir_movimentacao(uuid, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Validação explícita de club_id e can_access_club nas RPCs de transações
-- -----------------------------------------------------------------------------
drop function if exists public.marcar_entrada_paga(uuid, text);

create or replace function public.marcar_entrada_paga(
  p_transaction_id uuid,
  p_metodo text default 'pix',
  p_club_id uuid default null
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player_id uuid;
  v_tx_club_id uuid;
  v_transaction public.transactions%rowtype;
  v_restante numeric(12,2);
  v_metodo text := coalesce(nullif(btrim(p_metodo), ''), 'pix');
begin
  if p_transaction_id is null then
    raise exception 'O identificador da transação (p_transaction_id) é obrigatório.';
  end if;

  if v_metodo not in ('pix', 'fichas') then
    raise exception 'Método de pagamento inválido (%). Use pix ou fichas.', v_metodo;
  end if;

  select player_id, club_id
    into v_player_id, v_tx_club_id
    from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception 'Entrada de fichas não encontrada para o ID informado (%).', p_transaction_id;
  end if;

  if not public.can_access_club(v_tx_club_id) then
    raise exception 'Sem permissão para movimentar lançamentos deste clube.';
  end if;

  if p_club_id is not null and v_tx_club_id <> p_club_id then
    raise exception 'Esta entrada de fichas não pertence ao clube ativo selecionado.';
  end if;

  perform 1
     from public.players
    where id = v_player_id
      for update;

  select *
    into v_transaction
    from public.transactions
   where id = p_transaction_id
     for update;

  if v_transaction.tipo <> 'buyin_fiado' then
    raise exception
      'Apenas entradas de fichas pendentes (buyin_fiado) podem ser marcadas como pagas (tipo atual: "%").',
      v_transaction.tipo;
  end if;

  if v_transaction.status_pagamento = 'pago' then
    raise exception 'Esta entrada de fichas já foi marcada como paga anteriormente.';
  end if;

  if v_transaction.status_pagamento <> 'pendente' then
    raise exception
      'Esta entrada de fichas não está pendente de pagamento (status atual: "%").',
      v_transaction.status_pagamento;
  end if;

  v_restante := greatest(0::numeric, v_transaction.valor - v_transaction.valor_pago_ou_abatido);

  update public.transactions
     set valor_pago_ou_abatido = v_transaction.valor,
         valor_recebido_pix = case
           when v_metodo = 'pix' then v_transaction.valor_recebido_pix + v_restante
           else v_transaction.valor_recebido_pix
         end,
         status_pagamento = 'pago',
         marcado_pago_direto = true,
         metodo_quitacao_card = v_metodo,
         pagamento_confirmado_at = now(),
         pagamento_confirmado_by = auth.uid()
   where id = p_transaction_id
   returning * into v_transaction;

  if v_restante > 0 then
    update public.players
       set saldo_atual = saldo_atual + v_restante
     where id = v_player_id;
  end if;

  return v_transaction;
end;
$$;

revoke execute on function public.marcar_entrada_paga(uuid, text, uuid) from public, anon;
grant execute on function public.marcar_entrada_paga(uuid, text, uuid) to authenticated, service_role;

drop function if exists public.confirmar_saque_pix(uuid);

create or replace function public.confirmar_saque_pix(
  p_transaction_id uuid,
  p_club_id uuid default null
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player_id uuid;
  v_tx_club_id uuid;
  v_transaction public.transactions%rowtype;
begin
  if p_transaction_id is null then
    raise exception 'O identificador da transação (p_transaction_id) é obrigatório.';
  end if;

  select player_id, club_id
    into v_player_id, v_tx_club_id
    from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception 'Transação não encontrada para o ID informado (%).', p_transaction_id;
  end if;

  if not public.can_access_club(v_tx_club_id) then
    raise exception 'Sem permissão para confirmar saques deste clube.';
  end if;

  if p_club_id is not null and v_tx_club_id <> p_club_id then
    raise exception 'Este saque não pertence ao clube ativo selecionado.';
  end if;

  -- Mantém a mesma ordem determinística de bloqueio (players -> transactions)
  perform 1
     from public.players
    where id = v_player_id
      for update;

  select *
    into v_transaction
    from public.transactions
   where id = p_transaction_id
     for update;

  if v_transaction.tipo <> 'cashout' then
    raise exception
      'Apenas transações do tipo "cashout" permitem confirmação de saque Pix (tipo atual: "%").',
      v_transaction.tipo;
  end if;

  if v_transaction.status_saque = 'pago' then
    raise exception 'Este saque Pix já foi confirmado anteriormente.';
  end if;

  if v_transaction.status_saque <> 'pendente' then
    raise exception
      'Esta transação não possui saque Pix pendente (status atual: "%").',
      v_transaction.status_saque;
  end if;

  update public.transactions
     set status_saque = 'pago',
         paid_by = auth.uid(),
         paid_at = now()
   where id = p_transaction_id
   returning * into v_transaction;

  return v_transaction;
end;
$$;

revoke execute on function public.confirmar_saque_pix(uuid, uuid) from public, anon;
grant execute on function public.confirmar_saque_pix(uuid, uuid) to authenticated, service_role;

drop function if exists public.editar_movimentacao(uuid, uuid, text, numeric, numeric, boolean, text);
drop function if exists public.editar_movimentacao(uuid, uuid, text, numeric, numeric, boolean, text, boolean);

create or replace function public.editar_movimentacao(
  p_transaction_id uuid,
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_valor_pago numeric default 0,
  p_gerar_saque_pix boolean default true,
  p_observacoes text default null,
  p_abater_fiado boolean default true,
  p_club_id uuid default null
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
  v_new_abater_fiado boolean;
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

  if not public.can_access_club(v_old_tx.club_id) then
    raise exception 'Sem permissão para editar lançamentos deste clube.';
  end if;

  if p_club_id is not null and v_old_tx.club_id <> p_club_id then
    raise exception 'Este lançamento não pertence ao clube ativo selecionado.';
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
  v_new_abater_fiado := case
    when p_tipo = 'cashout' then coalesce(p_abater_fiado, true)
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
      'abater_fiado', v_old_tx.abater_fiado,
      'observacoes', v_old_tx.observacoes
    ),
    jsonb_build_object(
      'player_id', p_player_id,
      'tipo', p_tipo,
      'valor', v_valor,
      'valor_pago_inicial', v_pago_inicial,
      'gerar_saque_pix', v_new_gerar_pix,
      'abater_fiado', v_new_abater_fiado,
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
         abater_fiado = v_new_abater_fiado,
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

revoke execute on function public.editar_movimentacao(uuid, uuid, text, numeric, numeric, boolean, text, boolean, uuid) from public, anon;
grant execute on function public.editar_movimentacao(uuid, uuid, text, numeric, numeric, boolean, text, boolean, uuid) to authenticated, service_role;

commit;
