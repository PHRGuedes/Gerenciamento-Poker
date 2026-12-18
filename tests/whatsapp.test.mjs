import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDailyClosingMessage,
  buildPlayerStatementMessage,
  buildPlayerStatementWhatsAppUrl,
  sanitizeBrazilianPhone,
} from "@/lib/utils/whatsapp";

test("sanitizeBrazilianPhone adiciona DDI 55 para números brasileiros", () => {
  assert.equal(sanitizeBrazilianPhone("(11) 98765-4321"), "5511987654321");
  assert.equal(sanitizeBrazilianPhone("011 3222-1100"), "551132221100");
  assert.equal(sanitizeBrazilianPhone("5511987654321"), "5511987654321");
  assert.equal(sanitizeBrazilianPhone(""), "");
});

test("buildPlayerStatementMessage inclui dívida, chave Pix e cards em aberto", () => {
  const message = buildPlayerStatementMessage({
    player: {
      nome: "Carlos Silva",
      nick: "Carlao",
      id_suprema: "998877",
      saldo_atual: -450,
    },
    clubSettings: {
      nome_clube: "Clube do Ph",
      plataforma: "Suprema",
      id_suprema: "66724",
      chave_pix: "pix@clubedoph.com",
    },
    unpaidEntries: [
      {
        created_at: "2026-12-18T14:00:00Z",
        valor: 500,
        valor_pago_ou_abatido: 50,
      },
    ],
    recentTransactions: [
      {
        tipo: "buyin_fiado",
        valor: 500,
        status_pagamento: "pendente",
        created_at: "2026-12-18T14:00:00Z",
      },
    ],
  });

  assert.match(message, /\*Clube do Ph\* \(Suprema • ID 66724\)/);
  assert.match(message, /Fiado em aberto/);
  assert.match(message, /450,00/);
  assert.match(message, /pix@clubedoph\.com/);
  assert.match(message, /Entradas NÃO PAGAS/);
  assert.match(message, /\[NÃO PAGO\]/);
});

test("buildPlayerStatementWhatsAppUrl usa telefone sanitizado ou fallback sem número", () => {
  const withPhone = buildPlayerStatementWhatsAppUrl({
    player: { nome: "Ana", telefone: "(21) 99999-1111", saldo_atual: 0 },
  });
  assert.equal(withPhone.startsWith("https://wa.me/5521999991111?text="), true);

  const withoutPhone = buildPlayerStatementWhatsAppUrl({
    player: { nome: "Ana", telefone: "", saldo_atual: 100 },
  });
  assert.equal(withoutPhone.startsWith("https://wa.me/?text="), true);
});

test("buildDailyClosingMessage formata resumo diário e posição geral", () => {
  const msg = buildDailyClosingMessage({
    metrics: {
      todayIso: "2026-12-18",
      caixaTotalPix: 1500,
      caixaJogadores: 900,
      caixaNossoEmConta: 600,
      despesasPendentes: 150,
      totalAReceberFiado: 300,
      debtorsCount: 2,
      saquesPendentes: 200,
      pendingWithdrawalsCount: 1,
      lastroCalculado: 1600,
      daily: {
        movimentacoesDiaCount: 8,
        fichasEnviadasDia: 1200,
        enviosDiaCount: 4,
        entradasPixDia: 1000,
        saquesPagosDia: 300,
        saldoPixDia: 700,
        rakeDia: 250,
      },
    },
    clubSettings: {
      nome_clube: "Clube do Ph",
      plataforma: "Suprema",
      id_suprema: "66724",
    },
  });

  assert.match(msg, /Fechamento do Dia — 18\/12\/2026/);
  assert.match(msg, /A pagar: R\$\s?150,00/);
  assert.match(msg, /Lastro calculado: \*R\$\s?1\.600,00\*/);
});
