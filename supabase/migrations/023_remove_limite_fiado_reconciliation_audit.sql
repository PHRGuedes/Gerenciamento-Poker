-- =============================================================================
-- Migration 023:
--   1. Remove coluna players.limite_fiado e p_forcar_limite de registrar_movimentacao
--   2. Cria tabela public.bank_reconciliations (Conciliação bancária diária)
--   3. Cria tabela public.club_audit_logs + triggers de auditoria ampliada
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Remoção completa de limite_fiado e consolidação de registrar_movimentacao
-- -----------------------------------------------------------------------------
alter table public.players
  drop column if exists limite_fiado;

drop function if exists public.registrar_movimentacao(uuid, text, numeric, text);
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric);
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean);
drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean, numeric, boolean, boolean);

create or replace function public.registrar_movimentacao(
  p_player_id uuid,
  p_tipo text,
  p_valor numeric,
  p_observacoes text default null,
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

revoke execute on function public.registrar_movimentacao(uuid, text, numeric, text, numeric, boolean, boolean) from public, anon;
grant execute on function public.registrar_movimentacao(uuid, text, numeric, text, numeric, boolean, boolean) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Conciliação bancária: public.bank_reconciliations
-- -----------------------------------------------------------------------------
create table if not exists public.bank_reconciliations (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  saldo_banco_informado numeric(12,2) not null,
  caixa_calculado numeric(12,2) not null,
  diferenca numeric(12,2) not null,
  observacoes text,
  reconciled_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bank_reconciliations_club_created
  on public.bank_reconciliations (club_id, created_at desc);

alter table public.bank_reconciliations enable row level security;

revoke all on table public.bank_reconciliations from public, anon;
grant select, insert on table public.bank_reconciliations to authenticated, service_role;

drop policy if exists bank_reconciliations_select_access on public.bank_reconciliations;
create policy bank_reconciliations_select_access
  on public.bank_reconciliations
  for select
  to authenticated
  using ((select public.can_access_club(club_id)));

drop policy if exists bank_reconciliations_insert_access on public.bank_reconciliations;
create policy bank_reconciliations_insert_access
  on public.bank_reconciliations
  for insert
  to authenticated
  with check ((select public.can_access_club(club_id)));

-- -----------------------------------------------------------------------------
-- 3. Trilha de Auditoria Ampliada: public.club_audit_logs + Triggers
-- -----------------------------------------------------------------------------
create table if not exists public.club_audit_logs (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  entidade text not null check (entidade in ('jogador', 'despesa', 'retirada', 'clube', 'conciliacao')),
  registro_id uuid not null,
  acao text not null check (acao in ('criacao', 'edicao', 'exclusao')),
  resumo text not null,
  dados_anteriores jsonb,
  dados_novos jsonb,
  performed_by uuid references auth.users(id) on delete set null,
  performed_at timestamptz not null default now()
);

create index if not exists idx_club_audit_logs_club_performed
  on public.club_audit_logs (club_id, performed_at desc);

alter table public.club_audit_logs enable row level security;

revoke all on table public.club_audit_logs from public, anon;
grant select on table public.club_audit_logs to authenticated, service_role;

drop policy if exists club_audit_logs_select_access on public.club_audit_logs;
create policy club_audit_logs_select_access
  on public.club_audit_logs
  for select
  to authenticated
  using ((select public.can_access_club(club_id)));

create or replace function public.log_player_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.nome is not distinct from old.nome
     and new.nick is not distinct from old.nick
     and new.id_suprema is not distinct from old.id_suprema
     and new.telefone is not distinct from old.telefone
     and new.funcao is not distinct from old.funcao
     and new.ativo is not distinct from old.ativo
     and new.observacoes is not distinct from old.observacoes then
    return new;
  end if;

  insert into public.club_audit_logs (
    club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
  )
  values (
    new.club_id,
    'jogador',
    new.id,
    'edicao',
    format('Jogador "%s" atualizado', coalesce(new.nick, new.nome)),
    jsonb_build_object(
      'nome', old.nome,
      'nick', old.nick,
      'id_suprema', old.id_suprema,
      'telefone', old.telefone,
      'funcao', old.funcao,
      'ativo', old.ativo,
      'observacoes', old.observacoes
    ),
    jsonb_build_object(
      'nome', new.nome,
      'nick', new.nick,
      'id_suprema', new.id_suprema,
      'telefone', new.telefone,
      'funcao', new.funcao,
      'ativo', new.ativo,
      'observacoes', new.observacoes
    ),
    auth.uid()
  );

  return new;
end;
$$;

drop trigger if exists trg_players_audit_update on public.players;
create trigger trg_players_audit_update
  after update on public.players
  for each row
  execute function public.log_player_audit();

create or replace function public.log_expense_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.club_audit_logs (
      club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
    )
    values (
      new.club_id,
      'despesa',
      new.id,
      'criacao',
      format('Despesa "%s" (R$ %s) registrada', new.descricao, to_char(new.valor, 'FM999999990D00')),
      null,
      jsonb_build_object(
        'descricao', new.descricao,
        'categoria', new.categoria,
        'valor', new.valor,
        'data_despesa', new.data_despesa,
        'paga', new.paga,
        'observacoes', new.observacoes
      ),
      coalesce(auth.uid(), new.created_by)
    );
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.club_audit_logs (
      club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
    )
    values (
      new.club_id,
      'despesa',
      new.id,
      'edicao',
      format('Despesa "%s" marcada como %s', new.descricao, case when new.paga then 'PAGA' else 'A PAGAR' end),
      jsonb_build_object('paga', old.paga, 'valor', old.valor, 'descricao', old.descricao),
      jsonb_build_object('paga', new.paga, 'valor', new.valor, 'descricao', new.descricao),
      auth.uid()
    );
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.club_audit_logs (
      club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
    )
    values (
      old.club_id,
      'despesa',
      old.id,
      'exclusao',
      format('Despesa "%s" (R$ %s) excluída', old.descricao, to_char(old.valor, 'FM999999990D00')),
      jsonb_build_object(
        'descricao', old.descricao,
        'categoria', old.categoria,
        'valor', old.valor,
        'data_despesa', old.data_despesa,
        'paga', old.paga
      ),
      null,
      auth.uid()
    );
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_expenses_audit on public.expenses;
create trigger trg_expenses_audit
  after insert or update or delete on public.expenses
  for each row
  execute function public.log_expense_audit();

create or replace function public.log_withdrawal_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.club_audit_logs (
      club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
    )
    values (
      new.club_id,
      'retirada',
      new.id,
      'criacao',
      format('Retirada (%s) de "%s" (R$ %s)', new.tipo_retirada, new.nome_socio, to_char(new.valor, 'FM999999990D00')),
      null,
      jsonb_build_object(
        'nome_socio', new.nome_socio,
        'tipo_retirada', new.tipo_retirada,
        'valor', new.valor,
        'data_retirada', new.data_retirada,
        'observacoes', new.observacoes
      ),
      coalesce(auth.uid(), new.created_by)
    );
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.club_audit_logs (
      club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
    )
    values (
      old.club_id,
      'retirada',
      old.id,
      'exclusao',
      format('Retirada (%s) de "%s" (R$ %s) excluída', old.tipo_retirada, old.nome_socio, to_char(old.valor, 'FM999999990D00')),
      jsonb_build_object(
        'nome_socio', old.nome_socio,
        'tipo_retirada', old.tipo_retirada,
        'valor', old.valor,
        'data_retirada', old.data_retirada
      ),
      null,
      auth.uid()
    );
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_withdrawals_audit on public.partner_withdrawals;
create trigger trg_withdrawals_audit
  after insert or delete on public.partner_withdrawals
  for each row
  execute function public.log_withdrawal_audit();

create or replace function public.log_club_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.nome is not distinct from old.nome
     and new.id_suprema is not distinct from old.id_suprema
     and new.plataforma is not distinct from old.plataforma
     and new.tipo_operacao is not distinct from old.tipo_operacao
     and new.chave_pix is not distinct from old.chave_pix
     and new.rake_padrao_percent is not distinct from old.rake_padrao_percent
     and new.cucurucho_padrao is not distinct from old.cucurucho_padrao
     and new.divisao_socios_definida is not distinct from old.divisao_socios_definida
     and new.divisao_socios_json is not distinct from old.divisao_socios_json
     and new.features is not distinct from old.features
     and new.plano is not distinct from old.plano
     and new.ativo is not distinct from old.ativo then
    return new;
  end if;

  insert into public.club_audit_logs (
    club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
  )
  values (
    new.id,
    'clube',
    new.id,
    'edicao',
    format('Configurações do clube "%s" atualizadas', new.nome),
    jsonb_build_object(
      'nome', old.nome,
      'chave_pix', old.chave_pix,
      'rake_padrao_percent', old.rake_padrao_percent,
      'cucurucho_padrao', old.cucurucho_padrao,
      'divisao_socios_definida', old.divisao_socios_definida,
      'divisao_socios_json', old.divisao_socios_json,
      'features', old.features,
      'plano', old.plano,
      'ativo', old.ativo
    ),
    jsonb_build_object(
      'nome', new.nome,
      'chave_pix', new.chave_pix,
      'rake_padrao_percent', new.rake_padrao_percent,
      'cucurucho_padrao', new.cucurucho_padrao,
      'divisao_socios_definida', new.divisao_socios_definida,
      'divisao_socios_json', new.divisao_socios_json,
      'features', new.features,
      'plano', new.plano,
      'ativo', new.ativo
    ),
    auth.uid()
  );

  return new;
end;
$$;

drop trigger if exists trg_clubs_audit_update on public.clubs;
create trigger trg_clubs_audit_update
  after update on public.clubs
  for each row
  execute function public.log_club_audit();

create or replace function public.log_reconciliation_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.club_audit_logs (
    club_id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by
  )
  values (
    new.club_id,
    'conciliacao',
    new.id,
    'criacao',
    format(
      'Conciliação bancária: banco R$ %s vs sistema R$ %s (dif.: R$ %s)',
      to_char(new.saldo_banco_informado, 'FM999999990D00'),
      to_char(new.caixa_calculado, 'FM999999990D00'),
      to_char(new.diferenca, 'FM999999990D00')
    ),
    null,
    jsonb_build_object(
      'saldo_banco_informado', new.saldo_banco_informado,
      'caixa_calculado', new.caixa_calculado,
      'diferenca', new.diferenca,
      'observacoes', new.observacoes
    ),
    coalesce(auth.uid(), new.reconciled_by)
  );
  return new;
end;
$$;

drop trigger if exists trg_reconciliations_audit_insert on public.bank_reconciliations;
create trigger trg_reconciliations_audit_insert
  after insert on public.bank_reconciliations
  for each row
  execute function public.log_reconciliation_audit();

-- Adiciona novas tabelas ao Supabase Realtime
do $$
declare
  v_table text;
  v_tables text[] := array['bank_reconciliations', 'club_audit_logs'];
begin
  foreach v_table in array v_tables loop
    if not exists (
      select 1
        from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end $$;

commit;
