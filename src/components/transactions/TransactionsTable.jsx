"use client";

import { useMemo, useState } from "react";
import { BookOpen, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Select";
import { formatCurrency, formatDateTime } from "@/lib/utils/formatters";

const TYPE_META = {
  buyin_pix: { label: "Buy-in Pix", variant: "success" },
  buyin_fiado: { label: "Buy-in Fiado", variant: "danger" },
  pagamento_fiado: { label: "Quitação Fiado", variant: "success" },
  cashout: { label: "Saque / Cash-out", variant: "warning" },
  ajuste: { label: "Ajuste", variant: "neutral" },
};

const PAYMENT_META = {
  pendente: { label: "Não Pago", variant: "danger" },
  pago: { label: "Pago (Pix)", variant: "success" },
  descontado_no_saque: { label: "Descontado", variant: "warning" },
  nao_aplicavel: { label: "—", variant: "neutral" },
};

const WITHDRAWAL_META = {
  pendente: { label: "Pix Pendente", variant: "warning" },
  pago: { label: "Pix Pago", variant: "success" },
  nao_aplicavel: { label: "—", variant: "neutral" },
};

export function TransactionsTable({ transactions, players }) {
  const [playerFilter, setPlayerFilter] = useState("todos");
  const [typeFilter, setTypeFilter] = useState("todos");
  const [paymentFilter, setPaymentFilter] = useState("todos");
  const [withdrawalFilter, setWithdrawalFilter] = useState("todos");

  const hasFilters =
    playerFilter !== "todos" ||
    typeFilter !== "todos" ||
    paymentFilter !== "todos" ||
    withdrawalFilter !== "todos";

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (playerFilter !== "todos" && tx.player_id !== playerFilter) {
        return false;
      }
      if (typeFilter !== "todos" && tx.tipo !== typeFilter) {
        return false;
      }
      if (paymentFilter !== "todos" && tx.status_pagamento !== paymentFilter) {
        return false;
      }
      if (withdrawalFilter !== "todos" && tx.status_saque !== withdrawalFilter) {
        return false;
      }
      return true;
    });
  }, [transactions, playerFilter, typeFilter, paymentFilter, withdrawalFilter]);

  function resetFilters() {
    setPlayerFilter("todos");
    setTypeFilter("todos");
    setPaymentFilter("todos");
    setWithdrawalFilter("todos");
  }

  const playerOptions = [
    { value: "todos", label: "Todos os jogadores" },
    ...players.map((p) => ({ value: p.id, label: `${p.nick} (${p.nome})` })),
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
            Livro-Razão (Histórico Completo)
          </h2>
          <p className="text-xs text-zinc-400">
            Registro auditável e imutável de todas as movimentações financeiras
            do clube.
          </p>
        </div>

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Limpar filtros</span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          aria-label="Filtrar histórico por jogador"
          options={playerOptions}
          value={playerFilter}
          onChange={(event) => setPlayerFilter(event.target.value)}
        />

        <Select
          aria-label="Filtrar histórico por tipo"
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          options={[
            { value: "todos", label: "Todos os tipos" },
            { value: "buyin_pix", label: "Buy-in Pix" },
            { value: "buyin_fiado", label: "Buy-in Fiado" },
            { value: "pagamento_fiado", label: "Quitação Fiado" },
            { value: "cashout", label: "Saque / Cash-out" },
            { value: "ajuste", label: "Ajuste" },
          ]}
        />

        <Select
          aria-label="Filtrar histórico por status de pagamento"
          value={paymentFilter}
          onChange={(event) => setPaymentFilter(event.target.value)}
          options={[
            { value: "todos", label: "Status pagamento: Todos" },
            { value: "pendente", label: "Não Pago" },
            { value: "pago", label: "Pago (Pix)" },
            { value: "descontado_no_saque", label: "Descontado no Saque" },
            { value: "nao_aplicavel", label: "Não aplicável" },
          ]}
        />

        <Select
          aria-label="Filtrar histórico por status de saque"
          value={withdrawalFilter}
          onChange={(event) => setWithdrawalFilter(event.target.value)}
          options={[
            { value: "todos", label: "Status saque: Todos" },
            { value: "pendente", label: "Pix Pendente" },
            { value: "pago", label: "Pix Pago" },
            { value: "nao_aplicavel", label: "Não aplicável" },
          ]}
        />
      </div>

      {filteredTransactions.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            hasFilters
              ? "Nenhuma movimentação encontrada com esses filtros"
              : "Livro-razão ainda sem lançamentos"
          }
          description={
            hasFilters
              ? "Ajuste ou limpe os filtros acima para visualizar outros lançamentos."
              : "Assim que fichas forem enviadas ou saques registrados, todo o histórico aparecerá aqui."
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Limpar filtros
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          {/* Cards para Mobile (< md) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredTransactions.map((tx) => {
              const typeMeta = TYPE_META[tx.tipo] ?? {
                label: tx.tipo,
                variant: "neutral",
              };
              const payMeta =
                PAYMENT_META[tx.status_pagamento] ?? PAYMENT_META.nao_aplicavel;
              const withdrawMeta =
                WITHDRAWAL_META[tx.status_saque] ??
                WITHDRAWAL_META.nao_aplicavel;

              return (
                <article
                  key={tx.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-zinc-100">
                        {tx.player?.nick || "Jogador"}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {formatDateTime(tx.created_at)}
                      </p>
                    </div>
                    <Badge variant={typeMeta.variant}>{typeMeta.label}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
                    <div>
                      <p className="text-zinc-500">Valor</p>
                      <p className="money mt-0.5 text-sm font-bold text-zinc-100">
                        {formatCurrency(tx.valor)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-zinc-500">Saque Pix</p>
                      <p className="money mt-0.5 text-sm font-semibold text-amber-400">
                        {Number(tx.valor_saque_pix ?? 0) > 0
                          ? formatCurrency(tx.valor_saque_pix)
                          : "—"}
                      </p>
                    </div>
                    {Number(tx.valor_abatido_fiado ?? 0) > 0 && (
                      <div className="col-span-2 border-t border-zinc-800 pt-1.5 text-rose-400">
                        Abatido de não pagos:{" "}
                        <span className="money font-semibold">
                          {formatCurrency(tx.valor_abatido_fiado)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {tx.status_pagamento !== "nao_aplicavel" && (
                        <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
                      )}
                      {tx.status_saque !== "nao_aplicavel" && (
                        <Badge variant={withdrawMeta.variant}>
                          {withdrawMeta.label}
                        </Badge>
                      )}
                    </div>
                    <span className="text-zinc-500">
                      {tx.createdByName || "Gestor"}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Tabela para Desktop (>= md) */}
          <div className="hidden overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="px-4 py-3.5">Data / Hora</th>
                    <th className="px-4 py-3.5">Jogador</th>
                    <th className="px-4 py-3.5">Operação</th>
                    <th className="px-4 py-3.5 text-right">Valor</th>
                    <th className="px-4 py-3.5 text-center">Pagamento</th>
                    <th className="px-4 py-3.5 text-right">Abatimento</th>
                    <th className="px-4 py-3.5 text-right">Saque Pix</th>
                    <th className="px-4 py-3.5 text-center">Status Saque</th>
                    <th className="px-4 py-3.5">Gestor</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-zinc-800/80">
                  {filteredTransactions.map((tx) => {
                    const typeMeta = TYPE_META[tx.tipo] ?? {
                      label: tx.tipo,
                      variant: "neutral",
                    };
                    const payMeta =
                      PAYMENT_META[tx.status_pagamento] ??
                      PAYMENT_META.nao_aplicavel;
                    const withdrawMeta =
                      WITHDRAWAL_META[tx.status_saque] ??
                      WITHDRAWAL_META.nao_aplicavel;

                    return (
                      <tr
                        key={tx.id}
                        className="transition hover:bg-zinc-800/35"
                      >
                        <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                          {formatDateTime(tx.created_at)}
                        </td>

                        <td className="px-4 py-3">
                          <p className="font-semibold text-zinc-100">
                            {tx.player?.nick || "—"}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {tx.player?.nome || "—"}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <Badge variant={typeMeta.variant}>
                            {typeMeta.label}
                          </Badge>
                          {tx.observacoes && (
                            <p className="mt-1 max-w-[180px] truncate text-xs text-zinc-500">
                              {tx.observacoes}
                            </p>
                          )}
                        </td>

                        <td className="money px-4 py-3 text-right font-semibold text-zinc-100 whitespace-nowrap">
                          {formatCurrency(tx.valor)}
                        </td>

                        <td className="px-4 py-3 text-center">
                          {tx.status_pagamento === "nao_aplicavel" ? (
                            <span className="text-zinc-600">—</span>
                          ) : (
                            <Badge variant={payMeta.variant}>
                              {payMeta.label}
                            </Badge>
                          )}
                        </td>

                        <td className="money px-4 py-3 text-right whitespace-nowrap">
                          {Number(tx.valor_abatido_fiado ?? 0) > 0 ? (
                            <span className="font-medium text-rose-400">
                              {formatCurrency(tx.valor_abatido_fiado)}
                            </span>
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                        </td>

                        <td className="money px-4 py-3 text-right whitespace-nowrap">
                          {Number(tx.valor_saque_pix ?? 0) > 0 ? (
                            <span className="font-semibold text-amber-400">
                              {formatCurrency(tx.valor_saque_pix)}
                            </span>
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-center">
                          {tx.status_saque === "nao_aplicavel" ? (
                            <span className="text-zinc-600">—</span>
                          ) : (
                            <Badge variant={withdrawMeta.variant}>
                              {withdrawMeta.label}
                            </Badge>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                          <p>{tx.createdByName || "—"}</p>
                          {tx.paidByName && (
                            <p className="text-[11px] text-emerald-500">
                              Pago por {tx.paidByName}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
