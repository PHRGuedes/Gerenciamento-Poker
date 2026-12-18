import test from "node:test";
import assert from "node:assert/strict";
import { getDashboardMetrics } from "@/lib/queries/dashboard";

function createQueryChain(result) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    or: () => chain,
    order: () => chain,
    limit: () => chain,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

function createMockSupabase({ rpcResult, tablesData }) {
  return {
    rpc: async () => rpcResult,
    from: (tableName) => createQueryChain(tablesData[tableName]),
  };
}

test("getDashboardMetrics falha de forma explícita sem clube ativo", async () => {
  const result = await getDashboardMetrics({}, null);
  assert.equal(result.ok, false);
  assert.match(result.error, /Clube ativo/);
});

test("getDashboardMetrics propaga erro da RPC get_dashboard_summary", async () => {
  const supabase = createMockSupabase({
    rpcResult: { data: null, error: { message: "Erro RPC simulado" } },
    tablesData: {
      players: { data: [], error: null },
      poker_tables: { data: [], error: null },
      table_templates: { data: [], error: null },
      transactions: { data: [], error: null },
      profiles: { data: [], error: null },
      bank_reconciliations: { data: [], error: null },
    },
  });

  const result = await getDashboardMetrics(supabase, { id: "club-1", nome: "Teste" });
  assert.equal(result.ok, false);
  assert.equal(result.error, "Erro RPC simulado");
});

test("getDashboardMetrics calcula caixa dividido, lastro, aging, conciliações e enriquecimento", async () => {
  const supabase = createMockSupabase({
    rpcResult: {
      data: {
        today_iso: "2026-12-18",
        entradas_pix: 2000,
        saques_pagos: 500,
        saques_pendentes: 1400,
        pending_withdrawals_count: 1,
        rake_acumulado: 600,
        total_despesas: 250,
        despesas_pagas: 100,
        despesas_pendentes: 150,
        total_retiradas: 50,
        fichas_enviadas_dia: 800,
        envios_dia_count: 2,
        entradas_pix_dia: 500,
        saques_pagos_dia: 200,
        rake_dia: 120,
        movimentacoes_dia_count: 3,
      },
      error: null,
    },
    tablesData: {
      players: {
        data: [
          { id: "p1", nome: "Ana", nick: "Aninha", saldo_atual: -300, ativo: true },
          { id: "p2", nome: "Beto", nick: "Betinho", saldo_atual: -100, ativo: false },
          { id: "p3", nome: "Caio", nick: "Caioba", saldo_atual: 200, ativo: true },
        ],
        error: null,
      },
      poker_tables: {
        data: [
          { id: "t1", nome_mesa: "NLH 1/2", opened_by: "u1", status: "aberta" },
        ],
        error: null,
      },
      table_templates: { data: [], error: null },
      transactions: {
        data: [
          {
            id: "tx1",
            player_id: "p1",
            created_by: "u1",
            valor: 1400,
            status_saque: "pendente",
            created_at: "2026-12-01T15:00:00Z",
          },
        ],
        error: null,
      },
      profiles: {
        data: [{ id: "u1", nome: "Pedro", nick: "PH" }],
        error: null,
      },
      bank_reconciliations: {
        data: [
          {
            id: "rec-1",
            saldo_banco_informado: 1350,
            caixa_calculado: 1350,
            diferenca: 0,
            reconciled_by: "u1",
            created_at: "2026-12-18T12:00:00Z",
          },
        ],
        error: null,
      },
    },
  });

  const result = await getDashboardMetrics(supabase, {
    id: "club-1",
    nome: "Clube do Ph",
    rake_padrao_percent: 5,
    cucurucho_padrao: 3,
  });

  assert.equal(result.ok, true);
  assert.equal(result.metrics.caixaTotalPix, 1350);
  assert.equal(result.metrics.caixaNossoEmConta, 450);
  assert.equal(result.metrics.caixaNossoLiquido, 300);
  assert.equal(result.metrics.caixaJogadores, 900);
  assert.equal(result.metrics.totalAReceberFiado, 400);
  assert.equal(result.metrics.lastroCalculado, 350);
  assert.equal(result.metrics.alertaLiquidez, true);
  assert.equal(result.metrics.deficitLiquidez, 50);
  assert.equal(result.metrics.daily.saldoPixDia, 300);

  assert.equal(result.debtors.length, 2);
  assert.equal(result.debtors[0].id, "p1");
  assert.equal(result.debtors[0].debtAgeDays, 17);
  assert.equal(result.reconciliations.length, 1);
  assert.equal(result.reconciliations[0].reconciledByName, "PH");
  assert.equal(result.activePlayers.length, 2);
  assert.equal(result.openTables[0].openedByName, "PH");
  assert.equal(result.recentTransactions[0].player.nick, "Aninha");
  assert.equal(result.recentTransactions[0].createdByName, "PH");
});
