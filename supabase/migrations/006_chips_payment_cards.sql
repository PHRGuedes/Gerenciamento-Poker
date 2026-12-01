-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 006: Cards de pagamento de fichas, abatimento FIFO no saque e RPC marcar_entrada_paga
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Evolução da tabela public.transactions (idempotente com IF NOT EXISTS)
-- -----------------------------------------------------------------------------
alter table public.transactions
  add column if not exists status_pagamento text not null default 'nao_aplicavel'
    check (status_pagamento in ('nao_aplicavel', 'pendente', 'pago', 'descontado_no_saque')),
  add column if not exists valor_pago_ou_abatido numeric(12,2) not null default 0
    check (valor_pago_ou_abatido >= 0),
  add column if not exists valor_recebido_pix numeric(12,2) not null default 0
    check (valor_recebido_pix >= 0),
  add column if not exists pagamento_confirmado_at timestamptz,
  add column if not exists pagamento_confirmado_by uuid references auth.users(id) on delete set null;

-- Backfill seguro caso existam registros anteriores à migration 006
update public.transactions
   set status_pagamento = 'pago',
       valor_pago_ou_abatido = valor,
       valor_recebido_pix = valor,
       pagamento_confirmado_at = coalesce(pagamento_confirmado_at, created_at),
       pagamento_confirmado_by = coalesce(pagamento_confirmado_by, created_by)
 where tipo = 'buyin_pix'
   and status_pagamento = 'nao_aplicavel';

update public.transactions
   set status_pagamento = 'pendente'
 where tipo = 'buyin_fiado'
   and status_pagamento = 'nao_aplicavel';

-- Índice para busca instantânea de cards não pagos por jogador
create index if not exists idx_transactions_player_status_pagamento
  on public.transactions (player_id, status_pagamento);

-- -----------------------------------------------------------------------------
-- 2. Substituição da função RPC public.registrar_movimentacao
-- Remove a assinatura antiga de 4 argumentos para evitar ambiguidade no PostgREST
-- e recria com p_forcar_limite boolean DEFAULT false (SECURITY INVOKER + FOR UPDATE).
-- -----------------------------------------------------------------------------
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text);

create or replace function public.registrar_movimentacao(
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_observacoes text default null,
  p_forcar_limite boolean default false
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_transaction public.transactions%rowtype;
  v_pending record;
  v_valor numeric(12,2);
  v_novo_saldo numeric(12,2);
  v_abatido numeric(12,2) := 0;
  v_saque numeric(12,2) := 0;
  v_status_saque text := 'nao_aplicavel';
  v_status_pagamento text := 'nao_aplicavel';
  v_valor_pago_ou_abatido numeric(12,2) := 0;
  v_valor_recebido_pix numeric(12,2) := 0;
  v_pagamento_confirmado_at timestamptz := null;
  v_pagamento_confirmado_by uuid := null;
  v_disponivel_fiado numeric(12,2);
  v_restante_distribuir numeric(12,2) := 0;
  v_falta_card numeric(12,2);
  v_aplicar numeric(12,2);
  v_novo_abatido_card numeric(12,2);
begin
  if p_player_id is null then
    raise exception 'O identificador do jogador (p_player_id) é obrigatório.';
  end if;

  if p_valor is null or round(p_valor, 2) <= 0 then
    raise exception 'O valor da movimentação deve ser maior que zero.';
  end if;

  v_valor := round(p_valor, 2);

  -- Bloqueia a linha do jogador para evitar condição de corrida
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
      -- Fichas enviadas — JÁ PAGO via Pix: não altera saldo_atual
      v_novo_saldo := v_player.saldo_atual;
      v_status_pagamento := 'pago';
      v_valor_pago_ou_abatido := v_valor;
      v_valor_recebido_pix := v_valor;
      v_pagamento_confirmado_at := now();
      v_pagamento_confirmado_by := auth.uid();
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'buyin_fiado' then
      -- Fichas enviadas — NÃO PAGO (Pendente): valida limite de fiado salvo autorização explícita
      if not coalesce(p_forcar_limite, false)
         and (v_player.saldo_atual - v_valor) < (-v_player.limite_fiado) then
        v_disponivel_fiado := greatest(0::numeric, v_player.limite_fiado + v_player.saldo_atual);
        raise exception
          'Limite de fiado excedido para "%" (saldo atual: R$ %, limite de fiado: R$ %, disponível: R$ %).',
          v_player.nick,
          to_char(v_player.saldo_atual, 'FM999999990D00'),
          to_char(v_player.limite_fiado, 'FM999999990D00'),
          to_char(v_disponivel_fiado, 'FM999999990D00');
      end if;

      v_novo_saldo := v_player.saldo_atual - v_valor;
      v_status_pagamento := 'pendente';
      v_valor_pago_ou_abatido := 0;
      v_valor_recebido_pix := 0;
      v_pagamento_confirmado_at := null;
      v_pagamento_confirmado_by := null;
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'pagamento_fiado' then
      -- Quitação avulsa via Pix: soma em saldo_atual e distribui FIFO nos cards pendentes
      v_novo_saldo := v_player.saldo_atual + v_valor;
      v_status_pagamento := 'nao_aplicavel';
      v_valor_pago_ou_abatido := 0;
      v_valor_recebido_pix := v_valor;
      v_pagamento_confirmado_at := now();
      v_pagamento_confirmado_by := auth.uid();
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

      v_restante_distribuir := v_valor;

      for v_pending in
        select id, valor, valor_pago_ou_abatido
          from public.transactions
         where player_id = v_player.id
           and tipo = 'buyin_fiado'
           and status_pagamento = 'pendente'
         order by created_at asc, id asc
           for update
      loop
        exit when v_restante_distribuir <= 0;

        v_falta_card := greatest(0::numeric, v_pending.valor - v_pending.valor_pago_ou_abatido);
        if v_falta_card <= 0 then
          continue;
        end if;

        v_aplicar := least(v_restante_distribuir, v_falta_card);
        v_novo_abatido_card := v_pending.valor_pago_ou_abatido + v_aplicar;

        if v_novo_abatido_card >= v_pending.valor then
          update public.transactions
             set valor_pago_ou_abatido = v_pending.valor,
                 status_pagamento = 'pago',
                 pagamento_confirmado_at = now(),
                 pagamento_confirmado_by = auth.uid()
           where id = v_pending.id;
        else
          update public.transactions
             set valor_pago_ou_abatido = v_novo_abatido_card
           where id = v_pending.id;
        end if;

        v_restante_distribuir := v_restante_distribuir - v_aplicar;
      end loop;

    when 'cashout' then
      -- Saque / Recolher fichas: abate entradas pendentes FIFO e gera pendência Pix apenas do líquido
      v_abatido := least(v_valor, greatest(0::numeric, -v_player.saldo_atual));
      v_saque := v_valor - v_abatido;
      v_novo_saldo := v_player.saldo_atual + v_abatido;
      v_status_pagamento := 'nao_aplicavel';
      v_valor_pago_ou_abatido := 0;
      v_valor_recebido_pix := 0;

      if v_saque > 0 then
        v_status_saque := 'pendente';
      else
        v_status_saque := 'nao_aplicavel';
      end if;

      if v_abatido > 0 then
        v_restante_distribuir := v_abatido;

        for v_pending in
          select id, valor, valor_pago_ou_abatido
            from public.transactions
           where player_id = v_player.id
             and tipo = 'buyin_fiado'
             and status_pagamento = 'pendente'
           order by created_at asc, id asc
             for update
        loop
          exit when v_restante_distribuir <= 0;

          v_falta_card := greatest(0::numeric, v_pending.valor - v_pending.valor_pago_ou_abatido);
          if v_falta_card <= 0 then
            continue;
          end if;

          v_aplicar := least(v_restante_distribuir, v_falta_card);
          v_novo_abatido_card := v_pending.valor_pago_ou_abatido + v_aplicar;

          if v_novo_abatido_card >= v_pending.valor then
            update public.transactions
               set valor_pago_ou_abatido = v_pending.valor,
                   status_pagamento = 'descontado_no_saque',
                   pagamento_confirmado_at = now(),
                   pagamento_confirmado_by = auth.uid()
             where id = v_pending.id;
          else
            update public.transactions
               set valor_pago_ou_abatido = v_novo_abatido_card
             where id = v_pending.id;
          end if;

          v_restante_distribuir := v_restante_distribuir - v_aplicar;
        end loop;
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
    status_pagamento,
    valor_pago_ou_abatido,
    valor_recebido_pix,
    pagamento_confirmado_at,
    pagamento_confirmado_by,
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
    v_status_pagamento,
    v_valor_pago_ou_abatido,
    v_valor_recebido_pix,
    v_pagamento_confirmado_at,
    v_pagamento_confirmado_by,
    nullif(btrim(p_observacoes), ''),
    auth.uid()
  )
  returning * into v_transaction;

  return v_transaction;
end;
$$;

grant execute on function public.registrar_movimentacao(uuid, text, numeric, text, boolean) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Nova função RPC public.marcar_entrada_paga(p_transaction_id uuid)
-- Marca um card buyin_fiado pendente como PAGO (Pix), quita o saldo restante
-- do jogador e registra quem confirmou o recebimento.
-- -----------------------------------------------------------------------------
create or replace function public.marcar_entrada_paga(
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
  v_restante numeric(12,2);
begin
  if p_transaction_id is null then
    raise exception 'O identificador da transação (p_transaction_id) é obrigatório.';
  end if;

  select player_id
    into v_player_id
    from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception 'Entrada de fichas não encontrada para o ID informado (%).', p_transaction_id;
  end if;

  -- Ordem determinística de bloqueio (players -> transactions) contra deadlocks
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
         valor_recebido_pix = v_transaction.valor_recebido_pix + v_restante,
         status_pagamento = 'pago',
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

grant execute on function public.marcar_entrada_paga(uuid) to authenticated, service_role;

commit;
