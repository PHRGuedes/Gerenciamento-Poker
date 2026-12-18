"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  Download,
  History,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { exportTransactionsCsvDataAction } from "@/actions/export";
import { deleteTransactionAction } from "@/actions/transactions";
import { EditTransactionModal } from "@/components/transactions/EditTransactionModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";
import { downloadCsv } from "@/lib/utils/export";
import {
  DATE_FILTER_OPTIONS,
  formatCurrency,
  formatDateTime,
  toSaoPauloDateIso,
} from "@/lib/utils/formatters";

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

const DEFAULT_PAGE_SIZE = 50;

export function TransactionsTable({
  transactions,
  players,
  auditLogs = [],
  pagination = null,
  filters = null,
  exportacaoEnabled = true,
  auditoriaEnabled = true,
  onActionSuccess,
}) {
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const playerFilter = filters?.jogador ?? "todos";
  const typeFilter = filters?.tipo ?? "todos";
  const paymentFilter = filters?.pagamento ?? "todos";
  const withdrawalFilter = filters?.saque ?? "todos";
  const dateFilter = filters?.periodo ?? "todas";
  const customStartDate = filters?.data_inicio ?? "";
  const customEndDate = filters?.data_fim ?? "";

  const currentPage = pagination?.currentPage ?? 1;
  const totalPages = pagination?.totalPages ?? 1;
  const totalCount = pagination?.totalCount ?? transactions.length;
  const pageSize = pagination?.pageSize ?? DEFAULT_PAGE_SIZE;

  const [editingTx, setEditingTx] = useState(null);
  const [editModalKey, setEditModalKey] = useState(0);
  const [deletingTx, setDeletingTx] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const deleteLock = useRef(false);

  const hasFilters =
    playerFilter !== "todos" ||
    typeFilter !== "todos" ||
    paymentFilter !== "todos" ||
    withdrawalFilter !== "todos" ||
    dateFilter !== "todas";

  const playerOptions = useMemo(
    () => [
      { value: "todos", label: "Todos os jogadores" },
      ...players.map((p) => ({ value: p.id, label: `${p.nick} (${p.nome})` })),
    ],
    [players]
  );

  function updateQueryParams(updates, { resetPage = true } = {}) {
    const params = new URLSearchParams(searchParams?.toString() ?? "");

    Object.entries(updates).forEach(([key, value]) => {
      if (
        value === undefined ||
        value === null ||
        value === "" ||
        value === "todos" ||
        value === "todas"
      ) {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    });

    if (resetPage) {
      params.delete("pagina");
    } else if (Number(params.get("pagina") ?? 1) <= 1) {
      params.delete("pagina");
    }

    const queryString = params.toString();
    const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;

    startTransition(() => {
      router.replace(targetUrl, { scroll: false });
    });
  }

  function resetFilters() {
    updateQueryParams({
      jogador: null,
      tipo: null,
      pagamento: null,
      saque: null,
      periodo: null,
      data_inicio: null,
      data_fim: null,
    });
  }

  function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) {
      return;
    }
    updateQueryParams({ pagina: nextPage }, { resetPage: false });
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const result = await exportTransactionsCsvDataAction({
        jogador: playerFilter,
        tipo: typeFilter,
        pagamento: paymentFilter,
        saque: withdrawalFilter,
        periodo: dateFilter,
        data_inicio: customStartDate,
        data_fim: customEndDate,
      });

      if (!result?.ok) {
        toast.error(result?.error || "Não foi possível exportar o CSV.");
        return;
      }

      const list = result.data ?? [];
      if (list.length === 0) {
        toast.info("Não há movimentações no filtro atual para exportar.");
        return;
      }

      const headers = [
        "Data/Hora",
        "Jogador (Nick)",
        "Jogador (Nome)",
        "Operação",
        "Valor (R$)",
        "Status Pagamento",
        "Pago Inicial (R$)",
        "Abatido Fiado (R$)",
        "Saque Pix (R$)",
        "Status Saque",
        "Gestor",
        "Observações",
      ];
      const rows = list.map((tx) => [
        formatDateTime(tx.created_at),
        tx.player?.nick || "",
        tx.player?.nome || "",
        TYPE_META[tx.tipo]?.label ?? tx.tipo,
        Number(tx.valor ?? 0).toFixed(2).replace(".", ","),
        PAYMENT_META[tx.status_pagamento]?.label ?? tx.status_pagamento,
        Number(tx.valor_pago_inicial ?? 0).toFixed(2).replace(".", ","),
        Number(tx.valor_abatido_fiado ?? 0).toFixed(2).replace(".", ","),
        Number(tx.valor_saque_pix ?? 0).toFixed(2).replace(".", ","),
        WITHDRAWAL_META[tx.status_saque]?.label ?? tx.status_saque,
        tx.createdByName || "",
        tx.observacoes || "",
      ]);

      downloadCsv("movimentacoes.csv", headers, rows);
      toast.success(`CSV exportado (${list.length} registros)!`);
    } finally {
      setExportingCsv(false);
    }
  }

  function openEditModal(tx) {
    setEditingTx(tx);
    setEditModalKey((prev) => prev + 1);
  }

  async function handleConfirmDelete() {
    if (!deletingTx || deleteLock.current) return;
    deleteLock.current = true;
    setDeletingBusy(true);

    try {
      const result = await deleteTransactionAction(deletingTx.id);
      if (!result?.ok) {
        toast.error(result?.error || "Não foi possível excluir o lançamento.");
        return;
      }

      toast.success("Lançamento excluído e saldo do jogador recalculado.");
      setDeletingTx(null);
      onActionSuccess?.();
    } catch {
      toast.error("Erro inesperado ao excluir lançamento.");
    } finally {
      deleteLock.current = false;
      setDeletingBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
            Livro-Razão (Histórico Completo)
          </h2>
          <p className="text-xs text-zinc-400">
            Registro auditável com edição e exclusão segura (recalcula saldo e
            cards automaticamente).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {exportacaoEnabled && (
            <Button
              variant="secondary"
              size="sm"
              loading={exportingCsv}
              onClick={handleExportCsv}
            >
              <Download className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
              <span>Exportar CSV</span>
            </Button>
          )}

          {auditoriaEnabled && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAuditModalOpen(true)}
            >
              <History className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
              <span>Histórico de Alterações ({auditLogs.length})</span>
            </Button>
          )}

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpar filtros</span>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select
          aria-label="Filtrar histórico por jogador"
          options={playerOptions}
          value={playerFilter}
          onChange={(event) =>
            updateQueryParams({ jogador: event.target.value })
          }
        />

        <Select
          aria-label="Filtrar histórico por tipo"
          value={typeFilter}
          onChange={(event) => updateQueryParams({ tipo: event.target.value })}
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
          onChange={(event) =>
            updateQueryParams({ pagamento: event.target.value })
          }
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
          onChange={(event) => updateQueryParams({ saque: event.target.value })}
          options={[
            { value: "todos", label: "Status saque: Todos" },
            { value: "pendente", label: "Pix Pendente" },
            { value: "pago", label: "Pix Pago" },
            { value: "nao_aplicavel", label: "Não aplicável" },
          ]}
        />

        <Select
          aria-label="Filtrar histórico por data"
          value={dateFilter}
          onChange={(event) => {
            const next = event.target.value;
            if (next === "custom") {
              const today = toSaoPauloDateIso(new Date());
              updateQueryParams({
                periodo: "custom",
                data_inicio: customStartDate || today,
                data_fim: customEndDate || today,
              });
            } else {
              updateQueryParams({
                periodo: next,
                data_inicio: null,
                data_fim: null,
              });
            }
          }}
          options={DATE_FILTER_OPTIONS}
        />
      </div>

      {dateFilter === "custom" && (
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 sm:flex-row sm:items-end">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 sm:pb-3">
            <CalendarDays
              className="h-4 w-4 text-emerald-400"
              aria-hidden="true"
            />
            <span>Período:</span>
          </div>

          <Input
            label="De"
            type="date"
            aria-label="Data inicial"
            inputClassName="[color-scheme:dark]"
            value={customStartDate}
            onChange={(event) =>
              updateQueryParams({
                periodo: "custom",
                data_inicio: event.target.value || toSaoPauloDateIso(new Date()),
              })
            }
            className="sm:max-w-[180px]"
          />

          <Input
            label="Até"
            type="date"
            aria-label="Data final"
            inputClassName="[color-scheme:dark]"
            value={customEndDate}
            onChange={(event) =>
              updateQueryParams({
                periodo: "custom",
                data_fim: event.target.value || toSaoPauloDateIso(new Date()),
              })
            }
            className="sm:max-w-[180px]"
          />
        </div>
      )}

      {transactions.length === 0 ? (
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
        <div className={`space-y-4 transition-opacity ${isPending ? "opacity-60" : ""}`}>
          {/* Cards para Mobile (< md) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {transactions.map((tx) => {
              const typeMeta = TYPE_META[tx.tipo] ?? {
                label: tx.tipo,
                variant: "neutral",
              };
              const payMeta =
                tx.status_pagamento === "pago" &&
                tx.metodo_quitacao_card === "fichas"
                  ? { label: "Pago (Fichas)", variant: "warning" }
                  : (PAYMENT_META[tx.status_pagamento] ??
                    PAYMENT_META.nao_aplicavel);
              const withdrawMeta =
                WITHDRAWAL_META[tx.status_saque] ??
                WITHDRAWAL_META.nao_aplicavel;
              const isCreditOnlyCashout =
                tx.tipo === "cashout" &&
                tx.gerar_saque_pix === false &&
                Number(tx.valor ?? 0) > Number(tx.valor_abatido_fiado ?? 0);

              return (
                <article
                  key={tx.id}
                  className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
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
                          : isCreditOnlyCashout
                            ? "Crédito"
                            : "—"}
                      </p>
                    </div>
                    {Number(tx.valor_pago_inicial ?? 0) > 0 &&
                      tx.tipo === "buyin_fiado" && (
                        <div className="col-span-2 border-t border-zinc-800 pt-1.5 text-emerald-400">
                          Pago parcial na entrada:{" "}
                          <span className="money font-semibold">
                            {formatCurrency(tx.valor_pago_inicial)}
                          </span>
                        </div>
                      )}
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
                      {isCreditOnlyCashout && (
                        <Badge variant="success">Crédito mantido</Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(tx)}
                        aria-label={`Editar lançamento de ${tx.player?.nick || "jogador"}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTx(tx)}
                        aria-label={`Excluir lançamento de ${tx.player?.nick || "jogador"}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition-colors hover:border-rose-500/40 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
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
                    <th className="px-4 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-zinc-800/80">
                  {transactions.map((tx) => {
                    const typeMeta = TYPE_META[tx.tipo] ?? {
                      label: tx.tipo,
                      variant: "neutral",
                    };
                    const payMeta =
                      tx.status_pagamento === "pago" &&
                      tx.metodo_quitacao_card === "fichas"
                        ? { label: "Pago (Fichas)", variant: "warning" }
                        : (PAYMENT_META[tx.status_pagamento] ??
                          PAYMENT_META.nao_aplicavel);
                    const withdrawMeta =
                      WITHDRAWAL_META[tx.status_saque] ??
                      WITHDRAWAL_META.nao_aplicavel;
                    const isCreditOnlyCashout =
                      tx.tipo === "cashout" &&
                      tx.gerar_saque_pix === false &&
                      Number(tx.valor ?? 0) >
                        Number(tx.valor_abatido_fiado ?? 0);

                    return (
                      <tr
                        key={tx.id}
                        className="transition-colors hover:bg-zinc-800/35"
                      >
                        <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-400">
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

                        <td className="money px-4 py-3 text-right font-semibold whitespace-nowrap text-zinc-100">
                          {formatCurrency(tx.valor)}
                        </td>

                        <td className="px-4 py-3 text-center">
                          {tx.status_pagamento === "nao_aplicavel" ? (
                            <span className="text-zinc-600">—</span>
                          ) : (
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <Badge variant={payMeta.variant}>
                                {payMeta.label}
                              </Badge>
                              {Number(tx.valor_pago_inicial ?? 0) > 0 &&
                                tx.tipo === "buyin_fiado" && (
                                  <span className="money text-[11px] text-emerald-400">
                                    Pix {formatCurrency(tx.valor_pago_inicial)}
                                  </span>
                                )}
                            </div>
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
                          {isCreditOnlyCashout ? (
                            <Badge variant="success">Crédito mantido</Badge>
                          ) : tx.status_saque === "nao_aplicavel" ? (
                            <span className="text-zinc-600">—</span>
                          ) : (
                            <Badge variant={withdrawMeta.variant}>
                              {withdrawMeta.label}
                            </Badge>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-400">
                          <p>{tx.createdByName || "—"}</p>
                          {tx.paidByName && (
                            <p className="text-[11px] text-emerald-500">
                              Pago por {tx.paidByName}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(tx)}
                              title="Editar lançamento"
                              aria-label={`Editar lançamento de ${tx.player?.nick || "jogador"}`}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
                            >
                              <Pencil
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingTx(tx)}
                              title="Excluir lançamento"
                              aria-label={`Excluir lançamento de ${tx.player?.nick || "jogador"}`}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition-colors hover:border-rose-500/40 hover:text-rose-400"
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            itemLabel="lançamentos"
            isPending={isPending}
            onPageChange={handlePageChange}
          />
        </div>
      )}

      {/* Modal de Histórico de Alterações e Exclusões */}
      <Modal
        isOpen={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        title="Histórico de Edições e Exclusões"
        description="Registro automático de quem alterou ou excluiu lançamentos no livro-razão."
        size="lg"
        footer={
          <Button
            variant="secondary"
            size="md"
            onClick={() => setAuditModalOpen(false)}
          >
            Fechar
          </Button>
        }
      >
        {auditLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-8 text-center text-xs text-zinc-500">
            Nenhuma edição ou exclusão registrada até o momento.
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
            {auditLogs.map((log) => {
              const oldData = log.dados_anteriores ?? {};
              const newData = log.dados_novos ?? null;
              const isDelete = log.acao === "exclusao";

              return (
                <div
                  key={log.id}
                  className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={isDelete ? "danger" : "warning"}>
                        {isDelete ? "Exclusão" : "Edição"}
                      </Badge>
                      <span className="font-semibold text-zinc-100">
                        {log.player_nick || log.player_nome || "Jogador"}
                      </span>
                    </div>
                    <span className="text-zinc-500">
                      {formatDateTime(log.performed_at)} •{" "}
                      <strong className="text-zinc-300">
                        {log.performedByName || "Gestor"}
                      </strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Antes
                      </p>
                      <p className="mt-1 text-zinc-300">
                        {TYPE_META[oldData.tipo]?.label ?? oldData.tipo} •{" "}
                        <span className="money font-bold text-zinc-100">
                          {formatCurrency(oldData.valor)}
                        </span>
                      </p>
                      {Number(oldData.valor_pago_inicial ?? 0) > 0 &&
                        oldData.tipo === "buyin_fiado" && (
                          <p className="money text-[11px] text-emerald-400">
                            Pago parcial:{" "}
                            {formatCurrency(oldData.valor_pago_inicial)}
                          </p>
                        )}
                      {oldData.observacoes && (
                        <p className="mt-0.5 truncate text-zinc-500">
                          {oldData.observacoes}
                        </p>
                      )}
                    </div>

                    {newData && (
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                          Depois
                        </p>
                        <p className="mt-1 text-zinc-200">
                          {TYPE_META[newData.tipo]?.label ?? newData.tipo} •{" "}
                          <span className="money font-bold text-emerald-300">
                            {formatCurrency(newData.valor)}
                          </span>
                        </p>
                        {Number(newData.valor_pago_inicial ?? 0) > 0 &&
                          newData.tipo === "buyin_fiado" && (
                            <p className="money text-[11px] text-emerald-400">
                              Pago parcial:{" "}
                              {formatCurrency(newData.valor_pago_inicial)}
                            </p>
                          )}
                        {newData.observacoes && (
                          <p className="mt-0.5 truncate text-zinc-400">
                            {newData.observacoes}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Modal de Edição */}
      {editingTx && (
        <EditTransactionModal
          key={editModalKey}
          isOpen={Boolean(editingTx)}
          transaction={editingTx}
          players={players}
          onClose={() => setEditingTx(null)}
          onSuccess={onActionSuccess}
        />
      )}

      {/* Modal de Confirmação de Exclusão */}
      <Modal
        isOpen={Boolean(deletingTx)}
        onClose={deletingBusy ? undefined : () => setDeletingTx(null)}
        title="Excluir Lançamento"
        description="Esta ação remove o lançamento do livro-razão e recalcula o saldo e os cards do jogador automaticamente."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={deletingBusy}
              onClick={() => setDeletingTx(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="md"
              loading={deletingBusy}
              onClick={handleConfirmDelete}
            >
              Excluir Lançamento
            </Button>
          </>
        }
      >
        {deletingTx && (
          <div className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-sm">
            <p className="font-semibold text-zinc-100">
              {deletingTx.player?.nick || "Jogador"}
            </p>
            <p className="text-xs text-zinc-400">
              {TYPE_META[deletingTx.tipo]?.label ?? deletingTx.tipo} •{" "}
              <span className="money font-semibold text-zinc-200">
                {formatCurrency(deletingTx.valor)}
              </span>
            </p>
            <p className="text-xs text-zinc-500">
              Registrado em {formatDateTime(deletingTx.created_at)}
            </p>
          </div>
        )}
      </Modal>
    </section>
  );
}
