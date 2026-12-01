"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  History,
  Loader2,
  MessageCircle,
  Phone,
} from "lucide-react";
import { getPlayerTransactionsAction } from "@/actions/players";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils/formatters";
import {
  buildPlayerStatementMessage,
  buildPlayerStatementWhatsAppUrl,
} from "@/lib/utils/whatsapp";

const TRANSACTION_BADGES = {
  buyin_pix: { label: "Buy-in Pix", variant: "success" },
  buyin_fiado: { label: "Buy-in Fiado", variant: "danger" },
  pagamento_fiado: { label: "Pagamento Fiado", variant: "success" },
  cashout: { label: "Cashout", variant: "warning" },
  ajuste: { label: "Ajuste", variant: "neutral" },
};

const PAYMENT_STATUS_BADGES = {
  pendente: { label: "NÃO PAGO", variant: "danger" },
  pago: { label: "PAGO", variant: "success" },
  descontado_no_saque: { label: "DESCONTADO", variant: "warning" },
};

const FUNCTION_LABELS = {
  gestor: "Gestor",
  socio_gestor: "Sócio-Gestor",
  jogador: "Jogador",
};

export function PlayerDetailDrawer({ isOpen, onClose, player, clubSettings }) {
  const [transactions, setTransactions] = useState([]);
  const [unpaidEntries, setUnpaidEntries] = useState([]);
  const [loadingTx, setLoadingTx] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!isOpen || !player?.id) {
      return undefined;
    }

    let cancelled = false;

    async function loadTransactions() {
      setLoadingTx(true);
      try {
        const result = await getPlayerTransactionsAction(player.id);
        if (!cancelled && result?.ok) {
          setTransactions(result.data ?? []);
          setUnpaidEntries(result.unpaidEntries ?? []);
        }
      } finally {
        if (!cancelled) {
          setLoadingTx(false);
        }
      }
    }

    loadTransactions();

    return () => {
      cancelled = true;
    };
  }, [isOpen, player?.id]);

  const statementMessage = useMemo(() => {
    if (!player) return "";
    return buildPlayerStatementMessage({
      player,
      clubSettings,
      recentTransactions: transactions,
      unpaidEntries,
    });
  }, [player, clubSettings, transactions, unpaidEntries]);

  const whatsAppUrl = useMemo(() => {
    if (!player) return "#";
    return buildPlayerStatementWhatsAppUrl({
      player,
      clubSettings,
      recentTransactions: transactions,
      unpaidEntries,
    });
  }, [player, clubSettings, transactions, unpaidEntries]);

  if (!player) {
    return null;
  }

  const saldo = Number(player.saldo_atual ?? 0);
  const totalFichas = Number(player.total_fichas ?? 0);
  const qtdEntradas = Number(player.qtd_entradas ?? 0);
  const totalSacado = Number(player.total_sacado ?? 0);

  async function handleCopyStatement() {
    try {
      await navigator.clipboard.writeText(statementMessage);
      setCopiedText(true);
      toast.success("Texto do extrato/cobrança copiado!");
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      toast.error("Não foi possível copiar o texto.");
    }
  }

  async function handleCopySupremaId() {
    try {
      await navigator.clipboard.writeText(String(player.id_suprema));
      setCopiedId(true);
      toast.success(`ID Suprema ${player.id_suprema} copiado!`);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      toast.error("Não foi possível copiar o ID Suprema.");
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${player.nick} — Extrato e WhatsApp`}
      description={`${player.nome} • ${
        FUNCTION_LABELS[player.funcao] ?? "Jogador"
      }`}
      size="lg"
      footer={
        <>
          <Button
            variant="secondary"
            size="md"
            onClick={handleCopyStatement}
            className="w-full sm:w-auto"
          >
            {copiedText ? (
              <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {copiedText ? "Texto copiado!" : "Copiar Texto da Cobrança"}
            </span>
          </Button>

          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-zinc-950 shadow-sm shadow-emerald-500/10 transition hover:bg-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 sm:w-auto"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Enviar Extrato no WhatsApp</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </>
      }
    >
      <div className="space-y-5">
        {/* Identificação rápida */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={player.ativo ? "success" : "danger"}>
            {player.ativo ? "Cadastro Ativo" : "Cadastro Bloqueado"}
          </Badge>

          <button
            type="button"
            onClick={handleCopySupremaId}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 font-mono text-xs text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-400"
          >
            <span>ID Suprema: {player.id_suprema}</span>
            {copiedId ? (
              <Check
                className="h-3.5 w-3.5 text-emerald-400"
                aria-hidden="true"
              />
            ) : (
              <Copy className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            )}
          </button>

          {player.telefone ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs text-zinc-300">
              <Phone className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
              <span>{player.telefone}</span>
            </span>
          ) : (
            <Badge variant="warning">Sem telefone cadastrado</Badge>
          )}
        </div>

        {/* Resumo financeiro individual */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
            <p className="text-xs text-zinc-500">Saldo Atual</p>
            <p
              className={`money mt-1 text-xl font-bold ${
                saldo < 0
                  ? "text-rose-400"
                  : saldo > 0
                    ? "text-emerald-400"
                    : "text-zinc-200"
              }`}
            >
              {formatCurrency(saldo)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {saldo < 0
                ? "Fiado em aberto"
                : saldo > 0
                  ? "Crédito em conta"
                  : "Conta quitada"}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
            <p className="text-xs text-zinc-500">Qtde de Fichas</p>
            <p className="money mt-1 text-xl font-bold text-zinc-100">
              {formatCurrency(totalFichas)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {qtdEntradas === 0
                ? "Nenhum envio registrado"
                : qtdEntradas === 1
                  ? "1 envio de fichas"
                  : `${qtdEntradas} envios de fichas`}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
            <p className="text-xs text-zinc-500">Total Cash-out / Saques</p>
            <p className="money mt-1 text-xl font-bold text-emerald-400">
              {formatCurrency(totalSacado)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Fichas recolhidas do jogador
            </p>
          </div>
        </div>

        {player.observacoes && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Observações
            </p>
            <p className="mt-1 text-sm text-zinc-300">{player.observacoes}</p>
          </div>
        )}

        {/* Entradas NÃO PAGAS em aberto */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <AlertCircle
                className="h-4 w-4 text-rose-400"
                aria-hidden="true"
              />
              <span>Entradas NÃO PAGAS</span>
            </h3>

            {!loadingTx && (
              <Badge variant={unpaidEntries.length > 0 ? "danger" : "success"}>
                {unpaidEntries.length > 0
                  ? `${unpaidEntries.length} pendente(s)`
                  : "Nenhuma pendência"}
              </Badge>
            )}
          </div>

          {loadingTx ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 py-4 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
              <span>Consultando pendências...</span>
            </div>
          ) : unpaidEntries.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-xs text-emerald-400">
              Este jogador não possui entradas de fichas pendentes de pagamento.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-xl border border-rose-500/30 bg-rose-500/5">
              {unpaidEntries.map((entry) => {
                const restante = Math.max(
                  0,
                  Number(entry.valor ?? 0) -
                    Number(entry.valor_pago_ou_abatido ?? 0)
                );

                return (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="danger">NÃO PAGO</Badge>
                        <span className="text-zinc-400">
                          {formatDateTime(entry.created_at)}
                        </span>
                      </div>
                      {entry.observacoes && (
                        <p className="mt-1 text-zinc-400">
                          {entry.observacoes}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="money text-sm font-bold text-rose-400">
                        {formatCurrency(restante)}
                      </p>
                      {Number(entry.valor_pago_ou_abatido ?? 0) > 0 && (
                        <p className="money text-[11px] text-zinc-400">
                          Original: {formatCurrency(entry.valor)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Histórico das últimas 5 movimentações reais */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <History className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <span>Últimas 5 movimentações</span>
            </h3>
            <span className="text-xs text-zinc-500">
              Incluídas automaticamente no WhatsApp
            </span>
          </div>

          {loadingTx ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 py-6 text-sm text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
              <span>Carregando histórico...</span>
            </div>
          ) : transactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-5 text-center text-sm text-zinc-500">
              Nenhuma movimentação financeira registrada para este jogador
              ainda.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/60">
              {transactions.slice(0, 5).map((tx) => {
                const badge = TRANSACTION_BADGES[tx.tipo] ?? {
                  label: tx.tipo,
                  variant: "neutral",
                };
                const payBadge = PAYMENT_STATUS_BADGES[tx.status_pagamento];

                return (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                        {payBadge && (
                          <Badge variant={payBadge.variant}>
                            {payBadge.label}
                          </Badge>
                        )}
                        <span className="text-xs text-zinc-500">
                          {formatDateTime(tx.created_at)}
                        </span>
                      </div>
                      {tx.observacoes && (
                        <p className="mt-1 truncate text-xs text-zinc-400">
                          {tx.observacoes}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="money font-semibold text-zinc-100">
                        {formatCurrency(tx.valor)}
                      </p>
                      {tx.tipo === "cashout" &&
                        Number(tx.valor_saque_pix ?? 0) > 0 && (
                          <p className="money text-[11px] text-amber-400">
                            Pix: {formatCurrency(tx.valor_saque_pix)} (
                            {tx.status_saque === "pago" ? "Pago" : "Pendente"})
                          </p>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Prévia da mensagem */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Prévia da mensagem para WhatsApp
          </p>
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 font-sans text-xs leading-relaxed text-zinc-300">
            {statementMessage}
          </pre>
        </div>
      </div>
    </Modal>
  );
}
