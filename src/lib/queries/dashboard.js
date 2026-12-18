import { computeDebtAgeDays, toSaoPauloDateIso } from "@/lib/utils/formatters";
import { round2 } from "@/lib/utils/numbers";

/**
 * Consulta métricas agregadas no PostgreSQL (via RPC) e apenas os registros
 * operacionais ativos em paralelo (Promise.all), evitando baixar todo o histórico.
 */
export async function getDashboardMetrics(supabase, club) {
  if (!club?.id) {
    return {
      ok: false,
      error: "Clube ativo não identificado.",
    };
  }

  const clubId = club.id;
  const txSelect =
    "id, player_id, tipo, valor, valor_abatido_fiado, valor_saque_pix, status_saque, status_pagamento, valor_pago_ou_abatido, valor_recebido_pix, abater_fiado, observacoes, created_by, paid_by, paid_at, pagamento_confirmado_at, created_at";

  const [
    summaryResult,
    playersResult,
    openTablesResult,
    templatesResult,
    pendingWithdrawalsResult,
    pendingChipEntriesResult,
    recentTransactionsResult,
    profilesResult,
    reconciliationsResult,
  ] = await Promise.all([
    supabase.rpc("get_dashboard_summary", { p_club_id: clubId }),
    supabase
      .from("players")
      .select(
        "id, nome, nick, id_suprema, telefone, funcao, saldo_atual, ativo"
      )
      .eq("club_id", clubId)
      .order("nick", { ascending: true }),
    supabase
      .from("poker_tables")
      .select(
        "id, template_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, status, rake_gerado, observacoes_abertura, opened_by, opened_at"
      )
      .eq("club_id", clubId)
      .eq("status", "aberta")
      .order("opened_at", { ascending: false }),
    supabase
      .from("table_templates")
      .select(
        "id, nome_modelo, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, observacoes"
      )
      .eq("club_id", clubId)
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select(txSelect)
      .eq("club_id", clubId)
      .eq("status_saque", "pendente")
      .order("created_at", { ascending: true })
      .limit(5),
    supabase
      .from("transactions")
      .select(txSelect)
      .eq("club_id", clubId)
      .eq("tipo", "buyin_fiado")
      .eq("status_pagamento", "pendente")
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select(txSelect)
      .eq("club_id", clubId)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("profiles")
      .select("id, nome, nick")
      .or(`club_id.eq.${clubId},is_super_admin.eq.true`),
    supabase
      .from("bank_reconciliations")
      .select(
        "id, saldo_banco_informado, caixa_calculado, diferenca, observacoes, reconciled_by, created_at"
      )
      .eq("club_id", clubId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const firstError =
    summaryResult.error ||
    playersResult.error ||
    openTablesResult.error ||
    templatesResult.error ||
    pendingWithdrawalsResult.error ||
    pendingChipEntriesResult.error ||
    recentTransactionsResult.error;

  if (firstError) {
    return {
      ok: false,
      error: firstError.message || "Erro ao carregar métricas do dashboard.",
    };
  }

  const summary = summaryResult.data ?? {};
  const players = playersResult.data ?? [];
  const profiles = profilesResult.data ?? [];
  const clubSettings = {
    ...club,
    nome_clube: club.nome,
  };

  const playersMap = new Map(players.map((p) => [p.id, p]));
  const profilesMap = new Map(
    profiles.map((prof) => [prof.id, prof.nick || prof.nome])
  );

  function enrichTransaction(tx) {
    return {
      ...tx,
      player: playersMap.get(tx.player_id) ?? null,
      createdByName: tx.created_by
        ? (profilesMap.get(tx.created_by) ?? null)
        : null,
    };
  }

  const entradasPix = Number(summary.entradas_pix ?? 0);
  const saquesPagos = Number(summary.saques_pagos ?? 0);
  const saquesPendentes = round2(summary.saques_pendentes ?? 0);
  const rakeAcumulado = round2(summary.rake_acumulado ?? 0);
  const totalDespesas = round2(summary.total_despesas ?? 0);
  const despesasPagas = round2(summary.despesas_pagas ?? totalDespesas);
  const despesasPendentes = round2(summary.despesas_pendentes ?? 0);
  const totalRetiradas = round2(summary.total_retiradas ?? 0);

  // Saldo real no banco agora (despesas ainda não pagas não saíram da conta Pix)
  const caixaTotalPix = round2(
    entradasPix - saquesPagos - despesasPagas - totalRetiradas
  );

  // Caixa Nosso (Rake): quanto do banco/resultado pertence ao clube (despesas descontam só do Rake)
  const caixaNossoEmConta = round2(
    rakeAcumulado - despesasPagas - totalRetiradas
  );
  const caixaNossoLiquido = round2(
    rakeAcumulado - totalDespesas - totalRetiradas
  );

  // Caixa Jogadores: (Entradas - Saques) - Rake acumulado (despesas/retiradas não afetam)
  const caixaJogadores = round2(caixaTotalPix - caixaNossoEmConta);
  const caixaRealPix = caixaTotalPix;

  const todayIso = summary.today_iso || toSaoPauloDateIso(new Date());

  const oldestUnpaidByPlayer = new Map();
  (pendingChipEntriesResult.data ?? []).forEach((tx) => {
    if (!oldestUnpaidByPlayer.has(tx.player_id)) {
      oldestUnpaidByPlayer.set(tx.player_id, tx.created_at);
    }
  });

  const debtors = players
    .filter((p) => Number(p.saldo_atual ?? 0) < 0)
    .map((p) => {
      const oldestDebtAt = oldestUnpaidByPlayer.get(p.id) ?? null;
      return {
        ...p,
        oldestDebtAt,
        debtAgeDays: oldestDebtAt ? computeDebtAgeDays(oldestDebtAt, todayIso) : 0,
      };
    })
    .sort((a, b) => Number(a.saldo_atual) - Number(b.saldo_atual));

  const totalAReceberFiado = round2(
    debtors.reduce((sum, p) => sum + Math.abs(Number(p.saldo_atual ?? 0)), 0)
  );

  const lucroLiquidoAcumulado = round2(rakeAcumulado - totalDespesas);
  const lucroDisponivelPosRetiradas = caixaNossoLiquido;

  const lastroCalculado = round2(
    caixaTotalPix + totalAReceberFiado - saquesPendentes
  );
  const alertaLiquidez = caixaTotalPix < saquesPendentes;
  const deficitLiquidez = alertaLiquidez
    ? round2(saquesPendentes - caixaTotalPix)
    : 0;

  const openTables = (openTablesResult.data ?? []).map((t) => ({
    ...t,
    openedByName: t.opened_by ? (profilesMap.get(t.opened_by) ?? null) : null,
  }));

  const entradasPixDia = round2(summary.entradas_pix_dia ?? 0);
  const saquesPagosDia = round2(summary.saques_pagos_dia ?? 0);

  const reconciliations = (reconciliationsResult?.data ?? []).map((item) => ({
    ...item,
    reconciledByName: item.reconciled_by
      ? (profilesMap.get(item.reconciled_by) ?? null)
      : null,
  }));

  return {
    ok: true,
    metrics: {
      caixaTotalPix,
      caixaRealPix,
      caixaJogadores,
      caixaNossoEmConta,
      caixaNossoLiquido,
      totalAReceberFiado,
      saquesPendentes,
      lucroLiquidoAcumulado,
      lucroDisponivelPosRetiradas,
      rakeAcumulado,
      totalDespesas,
      despesasPagas,
      despesasPendentes,
      totalRetiradas,
      lastroCalculado,
      alertaLiquidez,
      deficitLiquidez,
      pendingWithdrawalsCount: Number(summary.pending_withdrawals_count ?? 0),
      openTablesCount: openTables.length,
      debtorsCount: debtors.length,
      todayIso,
      daily: {
        fichasEnviadasDia: round2(summary.fichas_enviadas_dia ?? 0),
        enviosDiaCount: Number(summary.envios_dia_count ?? 0),
        entradasPixDia,
        saquesPagosDia,
        saldoPixDia: round2(entradasPixDia - saquesPagosDia),
        rakeDia: round2(summary.rake_dia ?? 0),
        movimentacoesDiaCount: Number(summary.movimentacoes_dia_count ?? 0),
      },
    },
    activePlayers: players.filter((p) => p.ativo),
    openTables,
    templates: templatesResult.data ?? [],
    pendingWithdrawals: (pendingWithdrawalsResult.data ?? []).map(
      enrichTransaction
    ),
    pendingChipEntries: (pendingChipEntriesResult.data ?? []).map(
      enrichTransaction
    ),
    debtors,
    reconciliations,
    recentTransactions: (recentTransactionsResult.data ?? []).map(
      enrichTransaction
    ),
    clubSettings,
    defaults: {
      rake: Number(clubSettings?.rake_padrao_percent ?? 5),
      cucurucho: Number(clubSettings?.cucurucho_padrao ?? 3),
    },
  };
}
