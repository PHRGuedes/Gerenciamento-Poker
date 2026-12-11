-- =============================================================================
-- Migration 018: Permitir Saque/Cash-out opcionalmente sem abater dívida de fiado
-- =============================================================================

alter table public.transactions
  add column if not exists abater_fiado boolean not null default true;

create or replace function public.recalcular_jogador(p_player_id uuid)
returns numeric
language plpgsql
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
           when marcado_pago_direto and coalesce(metodo_quitacao_card, 'pix') = 'pix' then valor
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
        if coalesce(v_tx.abater_fiado, true) then
          v_abatido := least(v_tx.valor, greatest(0::numeric, -v_saldo));
        else
          v_abatido := 0;
        end if;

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

create or replace function public.registrar_movimentacao(
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_observacoes text,
  p_forcar_limite boolean,
  p_valor_pago numeric,
  p_gerar_saque_pix boolean,
  p_abater_fiado boolean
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
  v_abater_fiado boolean := coalesce(p_abater_fiado, true);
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

  if not public.can_access_club(v_player.club_id) then
    raise exception 'Sem permissão para movimentar jogadores deste clube.';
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
      if v_abater_fiado then
        v_abatido := least(v_valor, greatest(0::numeric, -v_player.saldo_atual));
      else
        v_abatido := 0;
      end if;

      if v_gerar_pix then
        v_saque := v_valor - v_abatido;
        v_novo_saldo := v_player.saldo_atual + v_abatido;
        v_status_saque := case when v_saque > 0 then 'pendente' else 'nao_aplicavel' end;
      else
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
    club_id,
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
    abater_fiado,
    pagamento_confirmado_at,
    pagamento_confirmado_by,
    observacoes,
    created_by
  )
  values (
    v_player.club_id,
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
    case when p_tipo = 'cashout' then v_abater_fiado else true end,
    v_pagamento_confirmado_at,
    v_pagamento_confirmado_by,
    nullif(btrim(p_observacoes), ''),
    auth.uid()
  )
  returning * into v_transaction;

  return v_transaction;
end;
$$;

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
language sql
security invoker
set search_path = public
as $$
  select public.registrar_movimentacao(
    p_player_id,
    p_tipo,
    p_valor,
    p_observacoes,
    p_forcar_limite,
    p_valor_pago,
    p_gerar_saque_pix,
    true
  );
$$;

create or replace function public.editar_movimentacao(
  p_transaction_id uuid,
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_valor_pago numeric,
  p_gerar_saque_pix boolean,
  p_observacoes text,
  p_abater_fiado boolean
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
language sql
security invoker
set search_path = public
as $$
  select public.editar_movimentacao(
    p_transaction_id,
    p_player_id,
    p_tipo,
    p_valor,
    p_valor_pago,
    p_gerar_saque_pix,
    p_observacoes,
    true
  );
$$;

revoke execute on function public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean, boolean) from public, anon;
grant execute on function public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean, boolean) to authenticated, service_role;

revoke execute on function public.editar_movimentacao(uuid, uuid, text, numeric, numeric, boolean, text, boolean) from public, anon;
grant execute on function public.editar_movimentacao(uuid, uuid, text, numeric, numeric, boolean, text, boolean) to authenticated, service_role;
