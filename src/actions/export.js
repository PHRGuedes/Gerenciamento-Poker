"use server";

import { requireManager } from "@/lib/auth/require-manager";
import {
  buildSaoPauloDateFilterBounds,
  saoPauloDateBoundsToTimestampRange,
} from "@/lib/utils/formatters";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function exportTransactionsCsvDataAction(filters = {}) {
  const { clubId, features, supabase } = await requireManager();

  if (features?.exportacao === false) {
    return {
      ok: false,
      error: "A exportação está desativada para este clube.",
    };
  }

  let query = supabase
    .from("transactions")
    .select(
      "id, player_id, tipo, valor, valor_abatido_fiado, valor_saque_pix, status_saque, status_pagamento, valor_pago_inicial, valor_recebido_pix, gerar_saque_pix, metodo_quitacao_card, observacoes, created_by, paid_by, created_at"
    )
    .eq("club_id", clubId);

  if (filters.jogador && UUID_REGEX.test(filters.jogador)) {
    query = query.eq("player_id", filters.jogador);
  }
  if (filters.tipo && filters.tipo !== "todos") {
    query = query.eq("tipo", filters.tipo);
  }
  if (filters.pagamento && filters.pagamento !== "todos") {
    query = query.eq("status_pagamento", filters.pagamento);
  }
  if (filters.saque && filters.saque !== "todos") {
    query = query.eq("status_saque", filters.saque);
  }

  const dateBounds = buildSaoPauloDateFilterBounds(
    filters.periodo,
    filters.data_inicio,
    filters.data_fim
  );
  const { startIso, endIso } = saoPauloDateBoundsToTimestampRange(dateBounds);
  if (startIso) query = query.gte("created_at", startIso);
  if (endIso) query = query.lte("created_at", endIso);

  const [txResult, playersResult, profilesResult] = await Promise.all([
    query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(5000),
    supabase.from("players").select("id, nome, nick").eq("club_id", clubId),
    supabase
      .from("profiles")
      .select("id, nome, nick")
      .or(`club_id.eq.${clubId},is_super_admin.eq.true`),
  ]);

  if (txResult.error) {
    return {
      ok: false,
      error: "Não foi possível gerar os dados de movimentações para CSV.",
    };
  }

  const playersMap = new Map((playersResult.data ?? []).map((p) => [p.id, p]));
  const profilesMap = new Map(
    (profilesResult.data ?? []).map((prof) => [prof.id, prof.nick || prof.nome])
  );

  const rows = (txResult.data ?? []).map((tx) => ({
    ...tx,
    player: playersMap.get(tx.player_id) ?? null,
    createdByName: tx.created_by ? (profilesMap.get(tx.created_by) ?? null) : null,
    paidByName: tx.paid_by ? (profilesMap.get(tx.paid_by) ?? null) : null,
  }));

  return { ok: true, data: rows };
}

export async function exportClosedTablesCsvDataAction(filters = {}) {
  const { clubId, features, supabase } = await requireManager();

  if (features?.exportacao === false) {
    return {
      ok: false,
      error: "A exportação está desativada para este clube.",
    };
  }

  let query = supabase
    .from("poker_tables")
    .select(
      "id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, rake_gerado, observacoes_fechamento, opened_by, closed_by, opened_at, closed_at"
    )
    .eq("club_id", clubId)
    .eq("status", "encerrada");

  if (filters.modalidade && filters.modalidade !== "todas") {
    query = query.eq("modalidade", filters.modalidade);
  }

  if (filters.periodo && filters.periodo !== "todos") {
    const dateBounds = buildSaoPauloDateFilterBounds(filters.periodo);
    const { startIso, endIso } = saoPauloDateBoundsToTimestampRange(dateBounds);
    if (startIso) query = query.gte("closed_at", startIso);
    if (endIso) query = query.lte("closed_at", endIso);
  }

  const [tablesResult, profilesResult] = await Promise.all([
    query
      .order("closed_at", { ascending: false, nullsFirst: false })
      .order("opened_at", { ascending: false })
      .limit(5000),
    supabase
      .from("profiles")
      .select("id, nome, nick")
      .or(`club_id.eq.${clubId},is_super_admin.eq.true`),
  ]);

  if (tablesResult.error) {
    return {
      ok: false,
      error: "Não foi possível gerar os dados das mesas para CSV.",
    };
  }

  const profilesMap = new Map(
    (profilesResult.data ?? []).map((prof) => [prof.id, prof.nick || prof.nome])
  );

  const rows = (tablesResult.data ?? []).map((table) => ({
    ...table,
    openedByName: table.opened_by
      ? (profilesMap.get(table.opened_by) ?? null)
      : null,
    closedByName: table.closed_by
      ? (profilesMap.get(table.closed_by) ?? null)
      : null,
  }));

  return { ok: true, data: rows };
}
