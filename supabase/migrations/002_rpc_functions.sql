-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 002: Funções RPC transacionais (SECURITY INVOKER + FOR UPDATE)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. registrar_movimentacao
-- Registra buy-in Pix, buy-in fiado, pagamento de fiado ou cashout de forma
-- atômica, bloqueando a linha do jogador (FOR UPDATE) contra race conditions.
-- -----------------------------------------------------------------------------
create or replace function public.registrar_movimentacao(
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_observacoes text default null
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_transaction public.transactions%rowtype;
  v_valor numeric(12,2);
  v_novo_saldo numeric(12,2);
  v_abatido numeric(12,2) := 0;
  v_saque numeric(12,2) := 0;
  v_status_saque text := 'nao_aplicavel';
  v_disponivel_fiado numeric(12,2);
begin
  if p_player_id is null then
    raise exception 'O identificador do jogador (p_player_id) é obrigatório.';
  end if;

  if p_valor is null or round(p_valor, 2) <= 0 then
    raise exception 'O valor da movimentação deve ser maior que zero.';
  end if;

  v_valor := round(p_valor, 2);

  -- Bloqueia a linha do jogador na transação atual para evitar condição de corrida
  select *
    into v_player
    from public.players
   where id = p_player_id
     for update;

  if not found then
    raise exception 'Jogador não encontrado para o ID informado (%).', p_player_id;
  end if;

  case p_tipo
    when 'buyin_pix' then
      -- Entrada à vista via Pix: não altera o saldo da conta corrente do jogador
      v_novo_saldo := v_player.saldo_atual;
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'buyin_fiado' then
      -- Verifica se o novo saldo respeita o limite de fiado configurado
      if (v_player.saldo_atual - v_valor) < (-v_player.limite_fiado) then
        v_disponivel_fiado := greatest(0::numeric, v_player.limite_fiado + v_player.saldo_atual);
        raise exception
          'Limite de fiado excedido para "%" (saldo atual: R$ %, limite de fiado: R$ %, disponível para fiado: R$ %).',
          v_player.nick,
          to_char(v_player.saldo_atual, 'FM999999990D00'),
          to_char(v_player.limite_fiado, 'FM999999990D00'),
          to_char(v_disponivel_fiado, 'FM999999990D00');
      end if;

      v_novo_saldo := v_player.saldo_atual - v_valor;
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'pagamento_fiado' then
      -- Quitação parcial ou total de saldo devedor (ou crédito em conta)
      v_novo_saldo := v_player.saldo_atual + v_valor;
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'cashout' then
      -- Abate automaticamente eventual dívida de fiado antes de gerar saque Pix
      v_abatido := least(v_valor, greatest(0::numeric, -v_player.saldo_atual));
      v_saque := v_valor - v_abatido;
      v_novo_saldo := v_player.saldo_atual + v_abatido;

      if v_saque > 0 then
        v_status_saque := 'pendente';
      else
        v_status_saque := 'nao_aplicavel';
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
    player_id,
    tipo,
    valor,
    valor_abatido_fiado,
    valor_saque_pix,
    status_saque,
    observacoes,
    created_by
  )
  values (
    v_player.id,
    p_tipo,
    v_valor,
    v_abatido,
    v_saque,
    v_status_saque,
    nullif(btrim(p_observacoes), ''),
    auth.uid()
  )
  returning * into v_transaction;

  return v_transaction;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. confirmar_saque_pix
-- Confirma o pagamento via Pix de um cashout pendente, registrando quem pagou
-- e o horário exato com bloqueio transacional contra confirmações duplicadas.
-- -----------------------------------------------------------------------------
create or replace function public.confirmar_saque_pix(
  p_transaction_id uuid
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player_id uuid;
  v_transaction public.transactions%rowtype;
begin
  if p_transaction_id is null then
    raise exception 'O identificador da transação (p_transaction_id) é obrigatório.';
  end if;

  select player_id
    into v_player_id
    from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception 'Transação não encontrada para o ID informado (%).', p_transaction_id;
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

revoke all on function public.registrar_movimentacao(uuid, text, numeric, text) from public, anon;
grant execute on function public.registrar_movimentacao(uuid, text, numeric, text) to authenticated, service_role;

revoke all on function public.confirmar_saque_pix(uuid) from public, anon;
grant execute on function public.confirmar_saque_pix(uuid) to authenticated, service_role;

commit;
