-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 007: Pagamento parcial, remoção de fichas sem Pix, edição e exclusão
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Novas colunas em public.transactions para rastreabilidade determinística
-- -----------------------------------------------------------------------------
alter table public.transactions
  add column if not exists valor_pago_inicial numeric(12,2) not null default 0
    check (valor_pago_inicial >= 0),
  add column if not exists marcado_pago_direto boolean not null default false,
  add column if not exists gerar_saque_pix boolean not null default true;

-- Backfill seguro para cards fiados já quitados diretamente com 1 clique
update public.transactions
   set marcado_pago_direto = true
 where tipo = 'buyin_fiado'
   and status_pagamento = 'pago'
   and valor_recebido_pix >= valor
   and marcado_pago_direto = false;

-- -----------------------------------------------------------------------------
-- 2. Permissão de DELETE em public.transactions para gestores ativos (RLS)
-- -----------------------------------------------------------------------------
grant delete on public.transactions to authenticated;

drop policy if exists transactions_delete_manager on public.transactions;
create policy transactions_delete_manager
  on public.transactions
  for delete
  to authenticated
  using ((select public.is_active_manager()));

-- -----------------------------------------------------------------------------
-- 3. Função de recálculo determinístico por jogador (event-sourced replay)
-- Garante que saldo_atual e status_pagamento/valor_pago_ou_abatido dos cards
-- permaneçam 100% consistentes após edições ou exclusões de lançamentos.
-- -----------------------------------------------------------------------------
create or replace function public.recalcular_jogador(
  p_player_id uuid
)
returns numeric
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_saldo numeric(12,2) := 0;
  v_tx record;
  v_pending record;
  v_pago_inicial numeric(12,2);
  v_restante_distribuir numeric(12,2);
  v_falta_card numeric(12,2);
  v_aplicar numeric(12,2);
  v_novo_abatido numeric(12,2);
  v_abatido numeric(12,2);
  v_saque numeric(12,2);
  v_status_saque text;
begin
  if p_player_id is null then
    raise exception 'p_player_id é obrigatório para recálculo.';
  end if;

  perform 1
     from public.players
    where id = p_player_id
      for update;

  if not found then
    raise exception 'Jogador não encontrado para recálculo (%).', p_player_id;
  end if;

  -- Reseta todos os cards buyin_fiado para seu estado inicial antes do replay FIFO
  update public.transactions
     set status_pagamento = case
           when marcado_pago_direto then 'pago'
           else 'pendente'
         end,
         valor_pago_ou_abatido = case
           when marcado_pago_direto then valor
           else least(valor, greatest(0::numeric, coalesce(valor_pago_inicial, 0)))
         end,
         valor_recebido_pix = case
           when marcado_pago_direto then valor
           else least(valor, greatest(0::numeric, coalesce(valor_pago_inicial, 0)))
         end
   where player_id = p_player_id
     and tipo = 'buyin_fiado';

  for v_tx in
    select *
      from public.transactions
     where player_id = p_player_id
     order by created_at asc, id asc
       for update
  loop
    case v_tx.tipo
      when 'buyin_pix' then
        update public.transactions
           set status_pagamento = 'pago',
               valor_pago_ou_abatido = v_tx.valor,
               valor_recebido_pix = v_tx.valor,
               valor_abatido_fiado = 0,
               valor_saque_pix = 0,
               status_saque = 'nao_aplicavel'
         where id = v_tx.id;

      when 'buyin_fiado' then
        if not coalesce(v_tx.marcado_pago_direto, false) then
          v_pago_inicial := least(v_tx.valor, greatest(0::numeric, coalesce(v_tx.valor_pago_inicial, 0)));
          v_saldo := v_saldo - (v_tx.valor - v_pago_inicial);
        end if;

      when 'pagamento_fiado' then
        v_saldo := v_saldo + v_tx.valor;

        update public.transactions
           set status_pagamento = 'nao_aplicavel',
               valor_pago_ou_abatido = 0,
               valor_recebido_pix = v_tx.valor,
               valor_abatido_fiado = 0,
               valor_saque_pix = 0,
               status_saque = 'nao_aplicavel'
         where id = v_tx.id;

        v_restante_distribuir := v_tx.valor;

        for v_pending in
          select id, valor, valor_pago_ou_abatido
            from public.transactions
           where player_id = p_player_id
             and tipo = 'buyin_fiado'
             and status_pagamento = 'pendente'
             and (created_at < v_tx.created_at or (created_at = v_tx.created_at and id < v_tx.id))
           order by created_at asc, id asc
        loop
          exit when v_restante_distribuir <= 0;

          v_falta_card := greatest(0::numeric, v_pending.valor - v_pending.valor_pago_ou_abatido);
          if v_falta_card <= 0 then
            continue;
          end if;

          v_aplicar := least(v_restante_distribuir, v_falta_card);
          v_novo_abatido := v_pending.valor_pago_ou_abatido + v_aplicar;

          if v_novo_abatido >= v_pending.valor then
            update public.transactions
               set valor_pago_ou_abatido = v_pending.valor,
                   status_pagamento = 'pago'
             where id = v_pending.id;
          else
            update public.transactions
               set valor_pago_ou_abatido = v_novo_abatido
             where id = v_pending.id;
          end if;

          v_restante_distribuir := v_restante_distribuir - v_aplicar;
        end loop;

      when 'cashout' then
        v_abatido := least(v_tx.valor, greatest(0::numeric, -v_saldo));

        if coalesce(v_tx.gerar_saque_pix, true) then
          v_saque := v_tx.valor - v_abatido;
          v_saldo := v_saldo + v_abatido;
          if v_saque <= 0 then
            v_status_saque := 'nao_aplicavel';
          elsif v_tx.status_saque = 'pago' then
            v_status_saque := 'pago';
          else
            v_status_saque := 'pendente';
          end if;
        else
          -- Apenas remover fichas e manter eventual excedente como crédito do jogador
          v_saque := 0;
          v_saldo := v_saldo + v_tx.valor;
          v_status_saque := 'nao_aplicavel';
        end if;

        update public.transactions
           set valor_abatido_fiado = v_abatido,
               valor_saque_pix = v_saque,
               status_saque = v_status_saque,
               status_pagamento = 'nao_aplicavel',
               valor_pago_ou_abatido = 0,
               valor_recebido_pix = 0,
               paid_at = case when v_status_saque = 'pago' then coalesce(v_tx.paid_at, now()) else null end,
               paid_by = case when v_status_saque = 'pago' then v_tx.paid_by else null end
         where id = v_tx.id;

        if v_abatido > 0 then
          v_restante_distribuir := v_abatido;

          for v_pending in
            select id, valor, valor_pago_ou_abatido
              from public.transactions
             where player_id = p_player_id
               and tipo = 'buyin_fiado'
               and status_pagamento = 'pendente'
               and (created_at < v_tx.created_at or (created_at = v_tx.created_at and id < v_tx.id))
             order by created_at asc, id asc
          loop
            exit when v_restante_distribuir <= 0;

            v_falta_card := greatest(0::numeric, v_pending.valor - v_pending.valor_pago_ou_abatido);
            if v_falta_card <= 0 then
              continue;
            end if;

            v_aplicar := least(v_restante_distribuir, v_falta_card);
            v_novo_abatido := v_pending.valor_pago_ou_abatido + v_aplicar;

            if v_novo_abatido >= v_pending.valor then
              update public.transactions
                 set valor_pago_ou_abatido = v_pending.valor,
                     status_pagamento = 'descontado_no_saque'
               where id = v_pending.id;
            else
              update public.transactions
                 set valor_pago_ou_abatido = v_novo_abatido
               where id = v_pending.id;
            end if;

            v_restante_distribuir := v_restante_distribuir - v_aplicar;
          end loop;
        end if;

      when 'ajuste' then
        v_saldo := v_saldo + v_tx.valor;
    end case;
  end loop;

  update public.players
     set saldo_atual = v_saldo
   where id = p_player_id;

  return v_saldo;
end;
$$;

grant execute on function public.recalcular_jogador(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. Atualização de public.registrar_movimentacao
-- Suporta pagamento parcial (p_valor_pago) e cashout sem Pix (p_gerar_saque_pix)
-- -----------------------------------------------------------------------------
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean);

create or replace function public.registrar_movimentacao(
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_observacoes text default null,
  p_forcar_limite boolean default false,
  p_valor_pago numeric default 0,
  p_gerar_saque_pix boolean default true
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
  v_pago_inicial numeric(12,2) := 0;
  v_fiado_restante numeric(12,2);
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
  v_gerar_pix boolean := coalesce(p_gerar_saque_pix, true);
begin
  if p_player_id is null then
    raise exception 'O identificador do jogador (p_player_id) é obrigatório.';
  end if;

  if p_valor is null or round(p_valor, 2) <= 0 then
    raise exception 'O valor da movimentação deve ser maior que zero.';
  end if;

  v_valor := round(p_valor, 2);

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
      v_novo_saldo := v_player.saldo_atual;
      v_status_pagamento := 'pago';
      v_pago_inicial := v_valor;
      v_valor_pago_ou_abatido := v_valor;
      v_valor_recebido_pix := v_valor;
      v_pagamento_confirmado_at := now();
      v_pagamento_confirmado_by := auth.uid();
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'buyin_fiado' then
      v_pago_inicial := round(coalesce(p_valor_pago, 0), 2);
      if v_pago_inicial < 0 or v_pago_inicial >= v_valor then
        raise exception 'Para pagamento parcial, o valor já pago deve ser entre R$ 0,00 e menor que R$ %.', to_char(v_valor, 'FM999999990D00');
      end if;

      v_fiado_restante := v_valor - v_pago_inicial;

      if not coalesce(p_forcar_limite, false)
         and (v_player.saldo_atual - v_fiado_restante) < (-v_player.limite_fiado) then
        v_disponivel_fiado := greatest(0::numeric, v_player.limite_fiado + v_player.saldo_atual);
        raise exception
          'Limite de fiado excedido para "%" (saldo atual: R$ %, limite de fiado: R$ %, disponível: R$ %).',
          v_player.nick,
          to_char(v_player.saldo_atual, 'FM999999990D00'),
          to_char(v_player.limite_fiado, 'FM999999990D00'),
          to_char(v_disponivel_fiado, 'FM999999990D00');
      end if;

      v_novo_saldo := v_player.saldo_atual - v_fiado_restante;
      v_status_pagamento := 'pendente';
      v_valor_pago_ou_abatido := v_pago_inicial;
      v_valor_recebido_pix := v_pago_inicial;
      v_pagamento_confirmado_at := case when v_pago_inicial > 0 then now() else null end;
      v_pagamento_confirmado_by := case when v_pago_inicial > 0 then auth.uid() else null end;
      v_abatido := 0;
      v_saque := 0;
      v_status_saque := 'nao_aplicavel';

    when 'pagamento_fiado' then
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
      v_abatido := least(v_valor, greatest(0::numeric, -v_player.saldo_atual));

      if v_gerar_pix then
        v_saque := v_valor - v_abatido;
        v_novo_saldo := v_player.saldo_atual + v_abatido;
        v_status_saque := case when v_saque > 0 then 'pendente' else 'nao_aplicavel' end;
      else
        -- Apenas remover fichas e manter excedente como crédito no clube (sem Pix)
        v_saque := 0;
        v_novo_saldo := v_player.saldo_atual + v_valor;
        v_status_saque := 'nao_aplicavel';
      end if;

      v_status_pagamento := 'nao_aplicavel';
      v_valor_pago_ou_abatido := 0;
      v_valor_recebido_pix := 0;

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
    valor_pago_inicial,
    valor_pago_ou_abatido,
    valor_recebido_pix,
    marcado_pago_direto,
    gerar_saque_pix,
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
    v_pago_inicial,
    v_valor_pago_ou_abatido,
    v_valor_recebido_pix,
    false,
    v_gerar_pix,
    v_pagamento_confirmado_at,
    v_pagamento_confirmado_by,
    nullif(btrim(p_observacoes), ''),
    auth.uid()
  )
  returning * into v_transaction;

  return v_transaction;
end;
$$;

grant execute on function public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Atualização de public.marcar_entrada_paga para marcar flag marcado_pago_direto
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
         marcado_pago_direto = true,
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

-- -----------------------------------------------------------------------------
-- 6. Novas funções RPC: editar_movimentacao e excluir_movimentacao
-- -----------------------------------------------------------------------------
create or replace function public.editar_movimentacao(
  p_transaction_id uuid,
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_valor_pago numeric default 0,
  p_gerar_saque_pix boolean default true,
  p_observacoes text default null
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

  if p_tipo = 'buyin_fiado' then
    v_pago_inicial := round(coalesce(p_valor_pago, 0), 2);
    if v_pago_inicial < 0 or v_pago_inicial >= v_valor then
      raise exception 'O valor já pago deve ser entre R$ 0,00 e menor que o total de fichas.';
    end if;
  elsif p_tipo = 'buyin_pix' then
    v_pago_inicial := v_valor;
  end if;

  -- Bloqueia em ordem determinística de UUID para evitar deadlocks se mudar o jogador
  if v_old_tx.player_id = p_player_id then
    perform 1 from public.players where id = p_player_id for update;
  elsif v_old_tx.player_id < p_player_id then
    perform 1 from public.players where id = v_old_tx.player_id for update;
    perform 1 from public.players where id = p_player_id for update;
  else
    perform 1 from public.players where id = p_player_id for update;
    perform 1 from public.players where id = v_old_tx.player_id for update;
  end if;

  update public.transactions
     set player_id = p_player_id,
         tipo = p_tipo,
         valor = v_valor,
         valor_pago_inicial = v_pago_inicial,
         marcado_pago_direto = case
           when p_tipo = 'buyin_fiado' then v_old_tx.marcado_pago_direto
           else false
         end,
         gerar_saque_pix = case
           when p_tipo = 'cashout' then coalesce(p_gerar_saque_pix, true)
           else true
         end,
         observacoes = nullif(btrim(p_observacoes), '')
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

grant execute on function public.editar_movimentacao(uuid, uuid, text, numeric, numeric, boolean, text) to authenticated, service_role;

create or replace function public.excluir_movimentacao(
  p_transaction_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player_id uuid;
begin
  if p_transaction_id is null then
    raise exception 'O identificador da transação é obrigatório.';
  end if;

  select player_id
    into v_player_id
    from public.transactions
   where id = p_transaction_id;

  if not found then
    raise exception 'Lançamento não encontrado (%).', p_transaction_id;
  end if;

  perform 1
     from public.players
    where id = v_player_id
      for update;

  delete from public.transactions
   where id = p_transaction_id;

  perform public.recalcular_jogador(v_player_id);

  return true;
end;
$$;

grant execute on function public.excluir_movimentacao(uuid) to authenticated, service_role;

commit;
