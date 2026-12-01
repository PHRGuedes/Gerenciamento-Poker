-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 008: Quitação de card fiado com Pix ou com Fichas
-- =============================================================================

alter table public.transactions
  add column if not exists metodo_quitacao_card text
    check (metodo_quitacao_card in ('pix', 'fichas'));

update public.transactions
   set metodo_quitacao_card = 'pix'
 where tipo = 'buyin_fiado'
   and marcado_pago_direto = true
   and metodo_quitacao_card is null;

create or replace function public.marcar_entrada_paga(
  p_transaction_id uuid,
  p_metodo text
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
  v_metodo text := coalesce(nullif(btrim(p_metodo), ''), 'pix');
begin
  if p_transaction_id is null then
    raise exception 'O identificador da transação (p_transaction_id) é obrigatório.';
  end if;

  if v_metodo not in ('pix', 'fichas') then
    raise exception 'Método de pagamento inválido (%). Use pix ou fichas.', v_metodo;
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

grant execute on function public.marcar_entrada_paga(uuid, text) to authenticated, service_role;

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
