-- =============================================================================
-- Migration 022: Consolida sobrecargas antigas de registrar_movimentacao em
--                assinatura única com defaults (evita ambiguidade PGRST203)
-- =============================================================================

begin;

drop function if exists public.registrar_movimentacao(uuid, text, numeric, text);
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric);
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean);
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean, boolean);

create or replace function public.registrar_movimentacao(
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_observacoes text default null,
  p_forcar_limite boolean default false,
  p_valor_pago numeric default 0,
  p_gerar_saque_pix boolean default true,
  p_abater_fiado boolean default true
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

revoke execute on function public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean, boolean) from public, anon;
grant execute on function public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean, boolean) to authenticated, service_role;

commit;
