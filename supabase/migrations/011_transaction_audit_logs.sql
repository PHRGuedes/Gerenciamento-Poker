-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 011: Trilha de auditoria para edições e exclusões de lançamentos
-- =============================================================================

create table if not exists public.transaction_audit_logs (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null,
  player_id uuid,
  player_nick text,
  player_nome text,
  acao text not null check (acao in ('edicao', 'exclusao')),
  dados_anteriores jsonb not null,
  dados_novos jsonb,
  performed_by uuid references auth.users(id) on delete set null,
  performed_at timestamptz not null default now()
);

create index if not exists idx_transaction_audit_logs_performed_at
  on public.transaction_audit_logs (performed_at desc);

alter table public.transaction_audit_logs enable row level security;

grant select, insert on public.transaction_audit_logs to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename = 'transaction_audit_logs'
       and policyname = 'audit_logs_select_manager'
  ) then
    create policy audit_logs_select_manager
      on public.transaction_audit_logs
      for select
      to authenticated
      using ((select public.is_active_manager()));
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename = 'transaction_audit_logs'
       and policyname = 'audit_logs_insert_manager'
  ) then
    create policy audit_logs_insert_manager
      on public.transaction_audit_logs
      for insert
      to authenticated
      with check ((select public.is_active_manager()));
  end if;
end $$;

-- Trigger automática ao excluir qualquer lançamento de public.transactions
create or replace function public.log_transaction_delete()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_player_nick text;
  v_player_nome text;
begin
  select nick, nome
    into v_player_nick, v_player_nome
    from public.players
   where id = old.player_id;

  insert into public.transaction_audit_logs (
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
    old.id,
    old.player_id,
    v_player_nick,
    v_player_nome,
    'exclusao',
    jsonb_build_object(
      'player_id', old.player_id,
      'tipo', old.tipo,
      'valor', old.valor,
      'valor_pago_inicial', old.valor_pago_inicial,
      'gerar_saque_pix', old.gerar_saque_pix,
      'status_pagamento', old.status_pagamento,
      'status_saque', old.status_saque,
      'observacoes', old.observacoes,
      'created_at', old.created_at
    ),
    null,
    auth.uid()
  );

  return old;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
     where tgname = 'trg_transactions_audit_delete'
  ) then
    create trigger trg_transactions_audit_delete
      before delete on public.transactions
      for each row
      execute function public.log_transaction_delete();
  end if;
end $$;

-- Atualiza editar_movimentacao para gravar snapshot antes/depois em transaction_audit_logs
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
  v_player_nick text;
  v_player_nome text;
  v_new_gerar_pix boolean;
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

  select nick, nome
    into v_player_nick, v_player_nome
    from public.players
   where id = p_player_id;

  v_new_gerar_pix := case
    when p_tipo = 'cashout' then coalesce(p_gerar_saque_pix, true)
    else true
  end;
  v_new_obs := nullif(btrim(p_observacoes), '');

  insert into public.transaction_audit_logs (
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
      'observacoes', v_old_tx.observacoes
    ),
    jsonb_build_object(
      'player_id', p_player_id,
      'tipo', p_tipo,
      'valor', v_valor,
      'valor_pago_inicial', v_pago_inicial,
      'gerar_saque_pix', v_new_gerar_pix,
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
