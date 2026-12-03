function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

const saoPauloDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function getSaoPauloDateIso(dateInput) {
  if (!dateInput) return "";
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";
  return saoPauloDateFormatter.format(date);
}

/**
 * Calcula os indicadores executivos e listas operacionais do Dashboard a partir
 * dos dados crus retornados pelo Supabase. Função pura para facilitar auditoria.
 */
export function computeDashboardMetrics({
  players = [],
  transactions = [],
  tables = [],
  templates = [],
  expenses = [],
  withdrawals = [],
  clubSettings = null,
  profiles = [],
  todayIso = getSaoPauloDateIso(new Date()),
}) {
  const playersMap = new Map(players.map((p) => [p.id, p]));
  const profilesMap = new Map(
    profiles.map((prof) => [prof.id, prof.nick || prof.nome])
  );

  let entradasPix = 0;
  let saquesPagos = 0;
  let saquesPendentes = 0;

  let fichasEnviadasDia = 0;
  let enviosDiaCount = 0;
  let entradasPixDia = 0;
  let saquesPagosDia = 0;
  let movimentacoesDiaCount = 0;

  transactions.forEach((tx) => {
    const valor = Number(tx.valor ?? 0);
    const recebidoPix = Number(tx.valor_recebido_pix ?? 0);
    const createdToday = getSaoPauloDateIso(tx.created_at) === todayIso;

    if (createdToday) {
      movimentacoesDiaCount += 1;
    }

    if (tx.tipo === "buyin_pix" || tx.tipo === "pagamento_fiado") {
      const amount = Math.max(valor, recebidoPix);
      entradasPix += amount;
      if (createdToday) {
        entradasPixDia += amount;
      }
    } else if (tx.tipo === "buyin_fiado" && recebidoPix > 0) {
      // Caso um card fiado tenha sido quitado com 1 clique via marcar_entrada_paga ou pago parcial
      entradasPix += recebidoPix;
      if (
        getSaoPauloDateIso(tx.pagamento_confirmado_at || tx.created_at) ===
        todayIso
      ) {
        entradasPixDia += recebidoPix;
      }
    }

    if (
      (tx.tipo === "buyin_pix" || tx.tipo === "buyin_fiado") &&
      createdToday
    ) {
      fichasEnviadasDia += valor;
      enviosDiaCount += 1;
    }

    if (tx.status_saque === "pago") {
      const saqueValor = Number(tx.valor_saque_pix ?? 0);
      saquesPagos += saqueValor;
      if (getSaoPauloDateIso(tx.paid_at || tx.created_at) === todayIso) {
        saquesPagosDia += saqueValor;
      }
    } else if (tx.status_saque === "pendente") {
      saquesPendentes += Number(tx.valor_saque_pix ?? 0);
    }
  });

  const totalDespesas = expenses.reduce(
    (sum, e) => sum + Number(e.valor ?? 0),
    0
  );

  const totalRetiradas = withdrawals.reduce(
    (sum, w) => sum + Number(w.valor ?? 0),
    0
  );

  const caixaRealPix = round2(
    entradasPix - saquesPagos - totalDespesas - totalRetiradas
  );

  const debtors = players
    .filter((p) => Number(p.saldo_atual ?? 0) < 0)
    .sort((a, b) => Number(a.saldo_atual) - Number(b.saldo_atual));

  const totalAReceberFiado = round2(
    debtors.reduce((sum, p) => sum + Math.abs(Number(p.saldo_atual ?? 0)), 0)
  );

  const openTables = tables
    .filter((t) => t.status === "aberta")
    .map((t) => ({
      ...t,
      openedByName: t.opened_by ? (profilesMap.get(t.opened_by) ?? null) : null,
    }));

  const rakeAcumulado = round2(
    tables
      .filter((t) => t.status === "encerrada")
      .reduce((sum, t) => sum + Number(t.rake_gerado ?? 0), 0)
  );

  const rakeDia = round2(
    tables
      .filter(
        (t) =>
          t.status === "encerrada" &&
          getSaoPauloDateIso(t.closed_at || t.opened_at) === todayIso
      )
      .reduce((sum, t) => sum + Number(t.rake_gerado ?? 0), 0)
  );

  const lucroLiquidoAcumulado = round2(rakeAcumulado - totalDespesas);
  const lucroDisponivelPosRetiradas = round2(
    lucroLiquidoAcumulado - totalRetiradas
  );

  const saquesPendentesRounded = round2(saquesPendentes);
  const lastroCalculado = round2(
    caixaRealPix + totalAReceberFiado - saquesPendentesRounded
  );
  const alertaLiquidez = caixaRealPix < saquesPendentesRounded;
  const deficitLiquidez = alertaLiquidez
    ? round2(saquesPendentesRounded - caixaRealPix)
    : 0;

  const enrichedTransactions = transactions.map((tx) => ({
    ...tx,
    player: playersMap.get(tx.player_id) ?? null,
    createdByName: tx.created_by
      ? (profilesMap.get(tx.created_by) ?? null)
      : null,
  }));

  const allPendingWithdrawals = enrichedTransactions
    .filter((tx) => tx.status_saque === "pendente")
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  const pendingChipEntries = enrichedTransactions
    .filter(
      (tx) => tx.tipo === "buyin_fiado" && tx.status_pagamento === "pendente"
    )
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  return {
    metrics: {
      caixaRealPix,
      totalAReceberFiado,
      saquesPendentes: saquesPendentesRounded,
      lucroLiquidoAcumulado,
      lucroDisponivelPosRetiradas,
      rakeAcumulado,
      totalDespesas: round2(totalDespesas),
      totalRetiradas: round2(totalRetiradas),
      lastroCalculado,
      alertaLiquidez,
      deficitLiquidez,
      pendingWithdrawalsCount: allPendingWithdrawals.length,
      openTablesCount: openTables.length,
      debtorsCount: debtors.length,
      todayIso,
      daily: {
        fichasEnviadasDia: round2(fichasEnviadasDia),
        enviosDiaCount,
        entradasPixDia: round2(entradasPixDia),
        saquesPagosDia: round2(saquesPagosDia),
        saldoPixDia: round2(entradasPixDia - saquesPagosDia),
        rakeDia,
        movimentacoesDiaCount,
      },
    },
    activePlayers: players.filter((p) => p.ativo),
    openTables,
    templates,
    pendingWithdrawals: allPendingWithdrawals.slice(0, 5),
    pendingChipEntries,
    debtors,
    recentTransactions: enrichedTransactions.slice(0, 8),
    clubSettings,
    defaults: {
      rake: Number(clubSettings?.rake_padrao_percent ?? 5),
      cucurucho: Number(clubSettings?.cucurucho_padrao ?? 3),
    },
  };
}

/**
 * Consulta todos os dados necessários para o Dashboard Executivo em paralelo (Promise.all).
 */
export async function getDashboardMetrics(supabase) {
  const [
    playersResult,
    transactionsResult,
    tablesResult,
    templatesResult,
    expensesResult,
    withdrawalsResult,
    settingsResult,
    profilesResult,
  ] = await Promise.all([
    supabase
      .from("players")
      .select(
        "id, nome, nick, id_suprema, telefone, funcao, limite_fiado, saldo_atual, ativo"
      )
      .order("nick", { ascending: true }),
    supabase
      .from("transactions")
      .select(
        "id, player_id, tipo, valor, valor_abatido_fiado, valor_saque_pix, status_saque, status_pagamento, valor_pago_ou_abatido, valor_recebido_pix, observacoes, created_by, paid_by, paid_at, pagamento_confirmado_at, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("poker_tables")
      .select(
        "id, template_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, status, rake_gerado, observacoes_abertura, opened_by, opened_at, closed_at"
      )
      .order("opened_at", { ascending: false }),
    supabase
      .from("table_templates")
      .select(
        "id, nome_modelo, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, observacoes"
      )
      .order("created_at", { ascending: true }),
    supabase.from("expenses").select("id, valor"),
    supabase.from("partner_withdrawals").select("id, valor"),
    supabase
      .from("club_settings")
      .select(
        "id, nome_clube, id_suprema, plataforma, chave_pix, rake_padrao_percent, cucurucho_padrao"
      )
      .eq("id", 1)
      .maybeSingle(),
    supabase.from("profiles").select("id, nome, nick"),
  ]);

  const firstError =
    playersResult.error ||
    transactionsResult.error ||
    tablesResult.error ||
    templatesResult.error ||
    expensesResult.error ||
    withdrawalsResult.error ||
    settingsResult.error;

  if (firstError) {
    return {
      ok: false,
      error: firstError.message || "Erro ao carregar métricas do dashboard.",
    };
  }

  const computed = computeDashboardMetrics({
    players: playersResult.data ?? [],
    transactions: transactionsResult.data ?? [],
    tables: tablesResult.data ?? [],
    templates: templatesResult.data ?? [],
    expenses: expensesResult.data ?? [],
    withdrawals: withdrawalsResult.data ?? [],
    clubSettings: settingsResult.data ?? null,
    profiles: profilesResult.data ?? [],
  });

  return {
    ok: true,
    ...computed,
  };
}
