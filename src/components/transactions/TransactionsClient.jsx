"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Coins } from "lucide-react";
import { NewTransactionModal } from "@/components/transactions/NewTransactionModal";
import { PendingWithdrawalsCard } from "@/components/transactions/PendingWithdrawalsCard";
import { SentChipsCardsSection } from "@/components/transactions/SentChipsCardsSection";
import { TransactionsTable } from "@/components/transactions/TransactionsTable";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/utils/formatters";

export function TransactionsClient({
  activePlayers,
  allPlayers,
  sentChipEntries,
  pendingWithdrawals,
  allTransactions,
  ledgerPagination,
  ledgerFilters,
  caixaSummary = null,
  auditLogs = [],
  features = null,
}) {
  const fiadoEnabled = features?.fiado !== false;
  const exportacaoEnabled = features?.exportacao !== false;
  const auditoriaEnabled = features?.auditoria !== false;
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState("enviar_fichas");
  const [modalKey, setModalKey] = useState(0);

  const pendingCards = useMemo(
    () =>
      sentChipEntries.filter(
        (entry) => entry.status_pagamento === "pendente"
      ),
    [sentChipEntries]
  );

  const pendingCardsCount = caixaSummary
    ? Number(caixaSummary.pending_cards_count ?? 0)
    : pendingCards.length;

  const totalUnpaidAmount = useMemo(() => {
    if (caixaSummary) {
      return Number(caixaSummary.total_unpaid_amount ?? 0);
    }
    return pendingCards.reduce(
      (sum, entry) =>
        sum +
        Math.max(
          0,
          Number(entry.valor ?? 0) - Number(entry.valor_pago_ou_abatido ?? 0)
        ),
      0
    );
  }, [caixaSummary, pendingCards]);

  const pendingWithdrawalsCount = caixaSummary
    ? Number(caixaSummary.pending_withdrawals_count ?? 0)
    : pendingWithdrawals.length;

  const totalPendingWithdrawals = useMemo(() => {
    if (caixaSummary) {
      return Number(caixaSummary.total_pending_withdrawals ?? 0);
    }
    return pendingWithdrawals.reduce(
      (sum, tx) => sum + Number(tx.valor_saque_pix ?? 0),
      0
    );
  }, [caixaSummary, pendingWithdrawals]);

  const totalPixReceived = useMemo(() => {
    if (caixaSummary) {
      return Number(caixaSummary.total_pix_received ?? 0);
    }
    return allTransactions.reduce(
      (sum, tx) => sum + Number(tx.valor_recebido_pix ?? 0),
      0
    );
  }, [caixaSummary, allTransactions]);

  const totalPixPaidWithdrawals = useMemo(() => {
    if (caixaSummary) {
      return Number(caixaSummary.total_pix_paid_withdrawals ?? 0);
    }
    return allTransactions.reduce(
      (sum, tx) =>
        tx.status_saque === "pago"
          ? sum + Number(tx.valor_saque_pix ?? 0)
          : sum,
      0
    );
  }, [caixaSummary, allTransactions]);

  const netPixBalance = useMemo(
    () => Math.round((totalPixReceived - totalPixPaidWithdrawals) * 100) / 100,
    [totalPixReceived, totalPixPaidWithdrawals]
  );

  function openModal(tab) {
    setModalTab(tab);
    setModalKey((prev) => prev + 1);
    setModalOpen(true);
  }

  function handleRefresh() {
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Caixa e Fichas
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Envio de fichas com controle de pagamento em cards, desconto
            automático no saque e fila de Pix.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button
            variant="primary"
            size="md"
            onClick={() => openModal("enviar_fichas")}
          >
            <Coins className="h-4 w-4" aria-hidden="true" />
            <span>Enviar Fichas</span>
          </Button>

          <Button
            variant="secondary"
            size="md"
            onClick={() => openModal("cashout")}
          >
            <ArrowUpRight className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Saque / Cash-out</span>
          </Button>

          {fiadoEnabled && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => openModal("pagamento_fiado")}
            >
              <ArrowDownLeft
                className="h-4 w-4 text-emerald-400"
                aria-hidden="true"
              />
              <span>Quitar Fiado</span>
            </Button>
          )}
        </div>
      </header>

      {/* Indicadores rápidos de caixa */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Cards Não Pagos ({pendingCardsCount})
            </p>
            <p
              className={`money mt-1 text-2xl font-bold ${
                totalUnpaidAmount > 0 ? "text-rose-400" : "text-zinc-200"
              }`}
            >
              {formatCurrency(totalUnpaidAmount)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Saques Pix Pendentes ({pendingWithdrawalsCount})
            </p>
            <p
              className={`money mt-1 text-2xl font-bold ${
                totalPendingWithdrawals > 0 ? "text-amber-400" : "text-zinc-200"
              }`}
            >
              {formatCurrency(totalPendingWithdrawals)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Saldo Líquido em Pix
            </p>
            <p
              className={`money mt-1 text-2xl font-bold ${
                netPixBalance < 0
                  ? "text-rose-400"
                  : netPixBalance > 0
                    ? "text-emerald-400"
                    : "text-zinc-200"
              }`}
            >
              {formatCurrency(netPixBalance)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Recebido − Saques já pagos
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Movimento Pix (Bruto)
            </p>
            <div className="mt-1.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Recebido:</span>
                <span className="money font-semibold text-emerald-400">
                  + {formatCurrency(totalPixReceived)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Saques pagos:</span>
                <span className="money font-semibold text-rose-400">
                  - {formatCurrency(totalPixPaidWithdrawals)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Fila destacada de Saques Pix Pendentes */}
      <PendingWithdrawalsCard
        withdrawals={pendingWithdrawals}
        onActionSuccess={handleRefresh}
      />

      {/* Seção em Cards de Fichas Enviadas */}
      <SentChipsCardsSection
        entries={sentChipEntries}
        onActionSuccess={handleRefresh}
      />

      {/* Livro-Razão Completo */}
      <TransactionsTable
        transactions={allTransactions}
        players={allPlayers}
        auditLogs={auditLogs}
        pagination={ledgerPagination}
        filters={ledgerFilters}
        exportacaoEnabled={exportacaoEnabled}
        auditoriaEnabled={auditoriaEnabled}
        onActionSuccess={handleRefresh}
      />

      <NewTransactionModal
        key={modalKey}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialTab={modalTab}
        players={activePlayers}
        pendingEntries={pendingCards}
        fiadoEnabled={fiadoEnabled}
        onSuccess={handleRefresh}
      />
    </div>
  );
}
