import {
  formatCurrency,
  formatDate,
  formatDateTime,
} from "@/lib/utils/formatters";

const TRANSACTION_TYPE_LABELS = {
  buyin_pix: "Buy-in Pix",
  buyin_fiado: "Buy-in Fiado",
  pagamento_fiado: "Pagamento Fiado",
  cashout: "Cashout",
  ajuste: "Ajuste",
};

/**
 * Remove caracteres não numéricos e garante DDI 55 para números brasileiros (10 ou 11 dígitos).
 * @param {string | null | undefined} phone
 * @returns {string}
 */
export function sanitizeBrazilianPhone(phone) {
  const digits = String(phone ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "");

  if (!digits) {
    return "";
  }

  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}

/**
 * Monta o texto formatado em português com o extrato, entradas não pagas e eventual cobrança Pix do jogador.
 * @param {{ player: object, clubSettings?: object | null, recentTransactions?: Array<object>, unpaidEntries?: Array<object> }} params
 * @returns {string}
 */
export function buildPlayerStatementMessage({
  player,
  clubSettings = null,
  recentTransactions = [],
  unpaidEntries = [],
}) {
  const clubName = clubSettings?.nome_clube || "Clube";
  const clubPlatform = clubSettings?.plataforma || "";
  const clubSupremaId = clubSettings?.id_suprema || "";
  const pixKey = clubSettings?.chave_pix || "";

  const saldo = Number(player?.saldo_atual ?? 0);

  const clubHeader = clubSupremaId
    ? `*${clubName}* (${clubPlatform ? `${clubPlatform} • ` : ""}ID ${clubSupremaId})`
    : `*${clubName}*`;

  const lines = [clubHeader, `Extrato do Jogador`, ""];

  lines.push(
    `Jogador: *${player?.nome || "—"}*${
      player?.nick && player.nick !== player.nome ? ` (${player.nick})` : ""
    }`
  );
  if (player?.id_suprema) {
    lines.push(`ID na plataforma: ${player.id_suprema}`);
  }

  if (saldo < 0) {
    lines.push(
      `Situação: *Fiado em aberto*`,
      `Valor pendente para quitação: *${formatCurrency(Math.abs(saldo))}*`
    );
    if (pixKey) {
      lines.push("", `Chave Pix para pagamento: *${pixKey}*`);
    }
  } else if (saldo > 0) {
    lines.push(
      `Situação: *Saldo positivo (crédito)*`,
      `Saldo atual: *${formatCurrency(saldo)}*`
    );
  } else {
    lines.push(
      `Situação: *Saldo em dia*`,
      `Saldo atual: *${formatCurrency(0)}*`
    );
  }

  const pendingList = Array.isArray(unpaidEntries) ? unpaidEntries : [];
  if (pendingList.length > 0) {
    lines.push("", "*Entradas NÃO PAGAS (em aberto):*");
    pendingList.forEach((entry) => {
      const restante = Math.max(
        0,
        Number(entry.valor ?? 0) - Number(entry.valor_pago_ou_abatido ?? 0)
      );
      lines.push(
        `• ${formatDateTime(entry.created_at)} — Em aberto: ${formatCurrency(
          restante
        )}`
      );
    });
  }

  const lastFive = Array.isArray(recentTransactions)
    ? recentTransactions.slice(0, 5)
    : [];

  if (lastFive.length > 0) {
    lines.push("", "*Últimas movimentações:*");

    lastFive.forEach((tx) => {
      const tipoLabel = TRANSACTION_TYPE_LABELS[tx.tipo] || tx.tipo;
      const valorFmt = formatCurrency(tx.valor);
      const dataFmt = formatDateTime(tx.created_at);

      let extra = "";
      if (tx.tipo === "cashout" && Number(tx.valor_saque_pix ?? 0) > 0) {
        const statusLabel =
          tx.status_saque === "pago" ? "Pix pago" : "Pix pendente";
        extra = ` (${statusLabel}: ${formatCurrency(tx.valor_saque_pix)})`;
      } else if (tx.tipo === "buyin_fiado" && tx.status_pagamento) {
        const statusMap = {
          pendente: "NÃO PAGO",
          pago: "PAGO",
          descontado_no_saque: "DESCONTADO NO SAQUE",
        };
        if (statusMap[tx.status_pagamento]) {
          extra = ` [${statusMap[tx.status_pagamento]}]`;
        }
      }

      lines.push(`• ${dataFmt} — ${tipoLabel}: ${valorFmt}${extra}`);
    });
  }

  lines.push("", `Qualquer dúvida, estamos à disposição. Bom jogo!`);

  return lines.join("\n");
}

/**
 * Gera a URL pronta https://wa.me/... com telefone sanitizado e mensagem codificada.
 * @param {{ player: object, clubSettings?: object | null, recentTransactions?: Array<object>, unpaidEntries?: Array<object> }} params
 * @returns {string}
 */
export function buildPlayerStatementWhatsAppUrl({
  player,
  clubSettings = null,
  recentTransactions = [],
  unpaidEntries = [],
}) {
  const sanitizedPhone = sanitizeBrazilianPhone(player?.telefone);
  const message = buildPlayerStatementMessage({
    player,
    clubSettings,
    recentTransactions,
    unpaidEntries,
  });
  const encodedMessage = encodeURIComponent(message);

  if (!sanitizedPhone) {
    return `https://wa.me/?text=${encodedMessage}`;
  }

  return `https://wa.me/${sanitizedPhone}?text=${encodedMessage}`;
}

/**
 * Monta o resumo de fechamento diário para enviar no grupo dos sócios via WhatsApp.
 */
export function buildDailyClosingMessage({ metrics, clubSettings = null }) {
  const clubName = clubSettings?.nome_clube || "Clube";
  const clubPlatform = clubSettings?.plataforma || "";
  const clubSupremaId = clubSettings?.id_suprema || "";
  const daily = metrics?.daily ?? {};

  const clubHeader = clubSupremaId
    ? `*${clubName}* (${clubPlatform ? `${clubPlatform} • ` : ""}ID ${clubSupremaId})`
    : `*${clubName}*`;

  const lines = [
    clubHeader,
    `*Fechamento do Dia — ${formatDate(metrics?.todayIso)}*`,
    "",
    `*Movimentação de Hoje:*`,
    `• Lançamentos hoje: ${daily.movimentacoesDiaCount ?? 0}`,
    `• Fichas enviadas: ${formatCurrency(daily.fichasEnviadasDia ?? 0)} (${daily.enviosDiaCount ?? 0} envios)`,
    `• Entradas Pix hoje: + ${formatCurrency(daily.entradasPixDia ?? 0)}`,
    `• Saques Pix pagos hoje: - ${formatCurrency(daily.saquesPagosDia ?? 0)}`,
    `• Saldo líquido Pix (hoje): *${formatCurrency(daily.saldoPixDia ?? 0)}*`,
    `• Rake gerado hoje: *${formatCurrency(daily.rakeDia ?? 0)}*`,
    "",
    `*Posição Geral Agora:*`,
    `• Caixa Total (Pix): *${formatCurrency(metrics?.caixaTotalPix ?? metrics?.caixaRealPix ?? 0)}*`,
    `• Caixa Jogadores: ${formatCurrency(metrics?.caixaJogadores ?? 0)}`,
    `• Caixa Clube (Rake): *${formatCurrency(metrics?.caixaNossoEmConta ?? metrics?.caixaNossoLiquido ?? 0)}*${Number(metrics?.despesasPendentes ?? 0) > 0 ? ` (A pagar: ${formatCurrency(metrics.despesasPendentes)})` : ""}`,
    `• Fiado a receber: ${formatCurrency(metrics?.totalAReceberFiado ?? 0)} (${metrics?.debtorsCount ?? 0} jogador(es))`,
    `• Saques pendentes: ${formatCurrency(metrics?.saquesPendentes ?? 0)} (${metrics?.pendingWithdrawalsCount ?? 0})`,
    `• Lastro calculado: *${formatCurrency(metrics?.lastroCalculado ?? 0)}*`,
  ];

  return lines.join("\n");
}

export function buildDailyClosingWhatsAppUrl({ metrics, clubSettings = null }) {
  const message = buildDailyClosingMessage({ metrics, clubSettings });
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
