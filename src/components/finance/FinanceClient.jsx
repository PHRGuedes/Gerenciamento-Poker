"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  HandCoins,
  History,
  Info,
  Plus,
  Printer,
  Receipt,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  deleteExpenseAction,
  deleteWithdrawalAction,
  toggleExpensePaidAction,
} from "@/actions/finance";
import { ClubAuditModal } from "@/components/audit/ClubAuditModal";
import { ExpenseFormModal } from "@/components/finance/ExpenseFormModal";
import { WithdrawalFormModal } from "@/components/finance/WithdrawalFormModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { downloadCsv } from "@/lib/utils/export";
import { formatCurrency, formatDate } from "@/lib/utils/formatters";

const PERIOD_TABS = [
  { key: "semana", label: "Esta Semana" },
  { key: "mes", label: "Este Mês" },
  { key: "tudo", label: "Tudo" },
  { key: "custom", label: "Personalizado" },
];

const EXPENSE_CATEGORIES = {
  diamantes_suprema: { label: "Diamantes Suprema", variant: "warning" },
  taxa_liga: { label: "Taxa da Liga", variant: "danger" },
  rakeback_promocional: { label: "Rakeback / Promo", variant: "neutral" },
  outros: { label: "Outros", variant: "neutral" },
};

export function FinanceClient({
  period,
  dataInicio,
  dataFim,
  todayIso,
  rakeBruto,
  closedTablesCount,
  expenses,
  withdrawals,
  managers,
  clubAuditLogs = [],
  features = null,
  clubSettings,
}) {
  const exportacaoEnabled = features?.exportacao !== false;
  const auditoriaEnabled = features?.auditoria !== false;
  const router = useRouter();
  const toast = useToast();

  const [customStart, setCustomStart] = useState(dataInicio || todayIso);
  const [customEnd, setCustomEnd] = useState(dataFim || todayIso);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseModalKey, setExpenseModalKey] = useState(0);

  const [withdrawalModalOpen, setWithdrawalModalOpen] = useState(false);
  const [withdrawalModalKey, setWithdrawalModalKey] = useState(0);

  const [deletingItem, setDeletingItem] = useState(null); // { type: 'expense' | 'withdrawal', item }
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [togglingExpenseId, setTogglingExpenseId] = useState(null);
  const [auditModalOpen, setAuditModalOpen] = useState(false);

  const totalDespesas = useMemo(
    () => expenses.reduce((sum, item) => sum + Number(item.valor ?? 0), 0),
    [expenses]
  );

  const despesasPendentes = useMemo(
    () =>
      expenses.reduce(
        (sum, item) =>
          item.paga === false ? sum + Number(item.valor ?? 0) : sum,
        0
      ),
    [expenses]
  );

  const lucroLiquido = useMemo(
    () => Math.round((rakeBruto - totalDespesas) * 100) / 100,
    [rakeBruto, totalDespesas]
  );

  const totalRetirado = useMemo(
    () => withdrawals.reduce((sum, item) => sum + Number(item.valor ?? 0), 0),
    [withdrawals]
  );

  const lucroRetido = useMemo(
    () => Math.round((lucroLiquido - totalRetirado) * 100) / 100,
    [lucroLiquido, totalRetirado]
  );

  // Agrupamento de retiradas por sócio (e projeção opcional se divisão societária estiver ativa)
  const partnerSummary = useMemo(() => {
    const grouped = new Map();

    withdrawals.forEach((w) => {
      const key = String(w.nome_socio || "Sócio").trim();
      const prev = grouped.get(key) ?? { nome: key, retirado: 0, count: 0 };
      prev.retirado += Number(w.valor ?? 0);
      prev.count += 1;
      grouped.set(key, prev);
    });

    const divisaoAtiva = Boolean(clubSettings?.divisao_socios_definida);
    const divisaoList = Array.isArray(clubSettings?.divisao_socios_json)
      ? clubSettings.divisao_socios_json
      : [];

    if (divisaoAtiva && divisaoList.length > 0) {
      return divisaoList.map((socio) => {
        const nomeSocio = String(socio.nome || "").trim();
        const percentual = Number(socio.percentual ?? 0);
        const matchKey = Array.from(grouped.keys()).find((k) =>
          k.toLowerCase().includes(nomeSocio.toLowerCase())
        );
        const retiradoInfo = matchKey ? grouped.get(matchKey) : null;
        const retirado = retiradoInfo?.retirado ?? 0;
        const projecao = Math.round(((lucroLiquido * percentual) / 100) * 100) / 100;
        const saldoSocio = Math.round((projecao - retirado) * 100) / 100;

        return {
          nome: nomeSocio,
          percentual,
          retirado,
          count: retiradoInfo?.count ?? 0,
          projecao,
          saldoSocio,
        };
      });
    }

    return Array.from(grouped.values()).sort(
      (a, b) => b.retirado - a.retirado
    );
  }, [withdrawals, clubSettings, lucroLiquido]);

  function handlePeriodChange(nextPeriod) {
    if (nextPeriod === "custom") {
      const start = customStart || todayIso;
      const end = customEnd || todayIso;
      router.push(
        `/financeiro?periodo=custom&data_inicio=${encodeURIComponent(
          start
        )}&data_fim=${encodeURIComponent(end)}`
      );
      return;
    }

    router.push(`/financeiro?periodo=${encodeURIComponent(nextPeriod)}`);
  }

  function handleApplyCustomRange(event) {
    event.preventDefault();
    if (!customStart || !customEnd) {
      toast.error("Informe a data inicial e a data final.");
      return;
    }
    if (customStart > customEnd) {
      toast.error("A data inicial não pode ser maior que a data final.");
      return;
    }
    router.push(
      `/financeiro?periodo=custom&data_inicio=${encodeURIComponent(
        customStart
      )}&data_fim=${encodeURIComponent(customEnd)}`
    );
  }

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    setDeletingBusy(true);

    try {
      const result =
        deletingItem.type === "expense"
          ? await deleteExpenseAction(deletingItem.item.id)
          : await deleteWithdrawalAction(deletingItem.item.id);

      if (!result?.ok) {
        toast.error(result?.error || "Não foi possível excluir o lançamento.");
        return;
      }

      toast.success(
        deletingItem.type === "expense"
          ? "Despesa excluída com sucesso."
          : "Retirada excluída com sucesso."
      );
      setDeletingItem(null);
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao excluir lançamento.");
    } finally {
      setDeletingBusy(false);
    }
  }

  async function handleToggleExpensePaid(expense) {
    const nextPaid = expense.paga === false;
    setTogglingExpenseId(expense.id);
    try {
      const result = await toggleExpensePaidAction(expense.id, nextPaid);
      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível atualizar o status da despesa."
        );
        return;
      }

      toast.success(
        nextPaid
          ? `Despesa "${expense.descricao}" marcada como PAGA (saiu do caixa).`
          : `Despesa "${expense.descricao}" marcada como A PAGAR.`
      );
      router.refresh();
    } finally {
      setTogglingExpenseId(null);
    }
  }

  function handleExportFinanceCsv() {
    const periodoLabel =
      period === "tudo"
        ? "Todo o histórico"
        : `${formatDate(dataInicio)} a ${formatDate(dataFim)}`;
    const fmt = (val) => Number(val ?? 0).toFixed(2).replace(".", ",");

    const headers = [
      "Seção",
      "Data",
      "Descrição / Sócio",
      "Categoria / Tipo",
      "Status",
      "Valor (R$)",
      "Observações",
    ];

    const rows = [
      ["RESUMO", periodoLabel, "Rake Bruto", `${closedTablesCount} mesas`, "—", fmt(rakeBruto), ""],
      ["RESUMO", periodoLabel, "Total Despesas", `${expenses.length} itens`, `A pagar: R$ ${fmt(despesasPendentes)}`, fmt(totalDespesas), ""],
      ["RESUMO", periodoLabel, "Caixa Clube (Rake)", "Rake - Despesas", "—", fmt(lucroLiquido), ""],
      ["RESUMO", periodoLabel, "Total Retirado Sócios", `${withdrawals.length} retiradas`, "—", fmt(totalRetirado), ""],
      ["RESUMO", periodoLabel, "Saldo Pós-Retiradas", "Caixa Clube líquido", "—", fmt(lucroRetido), ""],
      ...expenses.map((e) => [
        "DESPESA",
        formatDate(e.data_despesa),
        e.descricao,
        EXPENSE_CATEGORIES[e.categoria]?.label ?? e.categoria,
        e.paga === false ? "A Pagar" : "Paga",
        fmt(e.valor),
        e.observacoes || "",
      ]),
      ...withdrawals.map((w) => [
        "RETIRADA",
        formatDate(w.data_retirada),
        w.nome_socio,
        w.tipo_retirada === "rake" ? "Saque de Rake" : "Retirada Sócio",
        "Registrada",
        fmt(w.valor),
        w.observacoes || "",
      ]),
    ];

    downloadCsv(`financeiro-${period}.csv`, headers, rows);
    toast.success("Relatório financeiro exportado em CSV!");
  }

  return (
    <div className="space-y-8">
      {/* Cabeçalho e Filtros de Período */}
      <header className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
              Financeiro{clubSettings?.nome ? ` — ${clubSettings.nome}` : ""}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Apuração de rake bruto, despesas operacionais, lucro líquido e
              retiradas dos sócios.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {exportacaoEnabled && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleExportFinanceCsv}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Exportar CSV</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => window.print()}
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>Imprimir / PDF</span>
                </Button>
              </>
            )}

            {auditoriaEnabled && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAuditModalOpen(true)}
              >
                <History className="h-4 w-4" aria-hidden="true" />
                <span>Auditoria ({clubAuditLogs.length})</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setExpenseModalKey((prev) => prev + 1);
                setExpenseModalOpen(true);
              }}
              className="flex-1 sm:flex-initial"
            >
              <Plus className="h-4 w-4 text-rose-400" aria-hidden="true" />
              <span>Nova Despesa</span>
            </Button>

            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setWithdrawalModalKey((prev) => prev + 1);
                setWithdrawalModalOpen(true);
              }}
              className="flex-1 sm:flex-initial"
            >
              <HandCoins className="h-4 w-4" aria-hidden="true" />
              <span>Registrar Retirada</span>
            </Button>
          </div>
        </div>

        {/* Barra de período via searchParams */}
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Calendar className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              <span>Período:</span>
            </span>

            {PERIOD_TABS.map((tab) => {
              const active = period === tab.key;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handlePeriodChange(tab.key)}
                  className={`inline-flex h-9 cursor-pointer items-center rounded-xl px-3 text-xs font-semibold transition ${
                    active
                      ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/35"
                      : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {period === "custom" ? (
            <form
              onSubmit={handleApplyCustomRange}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="date"
                aria-label="Data inicial"
                value={customStart}
                onChange={(event) => setCustomStart(event.target.value)}
                className="h-9 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 outline-none focus:border-emerald-500"
              />
              <span className="text-xs text-zinc-500">até</span>
              <input
                type="date"
                aria-label="Data final"
                value={customEnd}
                onChange={(event) => setCustomEnd(event.target.value)}
                className="h-9 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 outline-none focus:border-emerald-500"
              />
              <Button type="submit" variant="secondary" size="sm">
                Aplicar
              </Button>
            </form>
          ) : (
            <p className="text-xs text-zinc-400">
              {period === "tudo"
                ? "Exibindo todo o histórico consolidado"
                : `Intervalo: ${formatDate(dataInicio)} até ${formatDate(
                    dataFim
                  )}`}
            </p>
          )}
        </div>
      </header>

      {/* 4 Cards de Resultado do Período */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Rake Bruto ({closedTablesCount} mesas)
            </p>
            <p className="money mt-1.5 text-2xl font-bold text-emerald-400">
              {formatCurrency(rakeBruto)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Mesas encerradas no período
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Despesas e Taxas ({expenses.length})
            </p>
            <p className="money mt-1.5 text-2xl font-bold text-rose-400">
              {formatCurrency(totalDespesas)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {despesasPendentes > 0
                ? `A pagar: ${formatCurrency(despesasPendentes)} • Desconta só do Rake`
                : "Diamantes, liga e custos (desconta do Rake)"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Caixa Clube (Rake)
            </p>
            <p
              className={`money mt-1.5 text-2xl font-bold ${
                lucroLiquido >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {formatCurrency(lucroLiquido)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Rake Bruto − Despesas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Retirado pelos Sócios
            </p>
            <p className="money mt-1.5 text-2xl font-bold text-amber-400">
              {formatCurrency(totalRetirado)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              Caixa Clube pós-retiradas:{" "}
              <span
                className={`money font-semibold ${
                  lucroRetido >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {formatCurrency(lucroRetido)}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* SEÇÃO: Despesas e Taxas */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-rose-400" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Despesas e Taxas Operacionais
              </h2>
              <p className="text-xs text-zinc-400">
                Compra de diamantes Suprema, taxas de liga, rakeback e outros
                gastos.
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setExpenseModalKey((prev) => prev + 1);
              setExpenseModalOpen(true);
            }}
            className="self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>+ Nova Despesa</span>
          </Button>
        </div>

        {expenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Nenhuma despesa registrada neste período"
            description="Lance compras de diamantes Suprema, taxas de liga ou promoções clicando em + Nova Despesa."
          />
        ) : (
          <>
            {/* Mobile cards */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {expenses.map((expense) => {
                const cat =
                  EXPENSE_CATEGORIES[expense.categoria] ??
                  EXPENSE_CATEGORIES.outros;

                async function handleToggleExpensePaid(expense) {
    const nextPaid = expense.paga === false;
    setTogglingExpenseId(expense.id);
    try {
      const result = await toggleExpensePaidAction(expense.id, nextPaid);
      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível atualizar o status da despesa."
        );
        return;
      }

      toast.success(
        nextPaid
          ? `Despesa "${expense.descricao}" marcada como PAGA (saiu do caixa).`
          : `Despesa "${expense.descricao}" marcada como A PAGAR.`
      );
      router.refresh();
    } finally {
      setTogglingExpenseId(null);
    }
  }

  return (
                  <article
                    key={expense.id}
                    className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-100">
                          {expense.descricao}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {formatDate(expense.data_despesa)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge variant={cat.variant}>{cat.label}</Badge>
                        <Badge
                          variant={expense.paga === false ? "amber" : "success"}
                        >
                          {expense.paga === false ? "A pagar" : "Paga"}
                        </Badge>
                      </div>
                    </div>

                    {expense.observacoes && (
                      <p className="text-xs text-zinc-400">
                        {expense.observacoes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-2.5">
                      <span className="money text-base font-bold text-rose-400">
                        - {formatCurrency(expense.valor)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={togglingExpenseId === expense.id}
                          onClick={() => handleToggleExpensePaid(expense)}
                        >
                          {expense.paga === false ? (
                            <>
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-emerald-400"
                                aria-hidden="true"
                              />
                              <span>Marcar Paga</span>
                            </>
                          ) : (
                            <>
                              <Clock
                                className="h-3.5 w-3.5 text-amber-400"
                                aria-hidden="true"
                              />
                              <span>Reabrir</span>
                            </>
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setDeletingItem({ type: "expense", item: expense })
                          }
                          className="text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>Excluir</span>
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <th className="px-4 py-3.5">Data</th>
                      <th className="px-4 py-3.5">Categoria</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">Descrição</th>
                      <th className="px-4 py-3.5 text-right">Valor</th>
                      <th className="px-4 py-3.5">Gestor</th>
                      <th className="px-4 py-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {expenses.map((expense) => {
                      const cat =
                        EXPENSE_CATEGORIES[expense.categoria] ??
                        EXPENSE_CATEGORIES.outros;

                      async function handleToggleExpensePaid(expense) {
    const nextPaid = expense.paga === false;
    setTogglingExpenseId(expense.id);
    try {
      const result = await toggleExpensePaidAction(expense.id, nextPaid);
      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível atualizar o status da despesa."
        );
        return;
      }

      toast.success(
        nextPaid
          ? `Despesa "${expense.descricao}" marcada como PAGA (saiu do caixa).`
          : `Despesa "${expense.descricao}" marcada como A PAGAR.`
      );
      router.refresh();
    } finally {
      setTogglingExpenseId(null);
    }
  }

  return (
                        <tr
                          key={expense.id}
                          className="transition hover:bg-zinc-800/35"
                        >
                          <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                            {formatDate(expense.data_despesa)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={cat.variant}>{cat.label}</Badge>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge
                              variant={
                                expense.paga === false ? "amber" : "success"
                              }
                            >
                              {expense.paga === false ? "A pagar" : "Paga"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-zinc-100">
                              {expense.descricao}
                            </p>
                            {expense.observacoes && (
                              <p className="text-xs text-zinc-500">
                                {expense.observacoes}
                              </p>
                            )}
                          </td>
                          <td className="money px-4 py-3 text-right font-bold text-rose-400 whitespace-nowrap">
                            - {formatCurrency(expense.valor)}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                            {expense.createdByName || "—"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                loading={togglingExpenseId === expense.id}
                                onClick={() => handleToggleExpensePaid(expense)}
                              >
                                {expense.paga === false ? (
                                  <>
                                    <CheckCircle2
                                      className="h-3.5 w-3.5 text-emerald-400"
                                      aria-hidden="true"
                                    />
                                    <span>Pagar</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock
                                      className="h-3.5 w-3.5 text-amber-400"
                                      aria-hidden="true"
                                    />
                                    <span>Reabrir</span>
                                  </>
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setDeletingItem({
                                    type: "expense",
                                    item: expense,
                                  })
                                }
                                aria-label={`Excluir despesa ${expense.descricao}`}
                                className="text-rose-400 hover:bg-rose-500/10"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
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

      {/* SEÇÃO: Retiradas de Sócios */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-amber-400" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Retiradas de Sócios
              </h2>
              <p className="text-xs text-zinc-400">
                {clubSettings?.divisao_socios_definida
                  ? "Divisão societária ativa: projeção calculada automaticamente sobre o lucro líquido do período."
                  : "Divisão societária ainda não definida — controle individual das retiradas acumuladas."}
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setWithdrawalModalKey((prev) => prev + 1);
              setWithdrawalModalOpen(true);
            }}
            className="self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>+ Registrar Retirada</span>
          </Button>
        </div>

        {/* Aviso se divisão ainda não definida */}
        {!clubSettings?.divisao_socios_definida && (
          <div className="flex items-start gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-xs text-zinc-400">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
              aria-hidden="true"
            />
            <span>
              O lucro líquido fica acumulado no clube sem rateio automático.
              Quando os sócios definirem os percentuais, ative em{" "}
              <strong className="text-zinc-200">Configurações</strong>.
            </span>
          </div>
        )}

        {/* Resumo agrupado por sócio */}
        {partnerSummary.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {partnerSummary.map((partner) => (
              <Card key={partner.nome}>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-bold text-zinc-100">
                      {partner.nome}
                    </p>
                    {partner.percentual !== undefined ? (
                      <Badge variant="success" className="money">
                        {partner.percentual}%
                      </Badge>
                    ) : (
                      <Badge variant="neutral">
                        {partner.count} retirada(s)
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-xs text-zinc-400">
                      Total retirado:
                    </span>
                    <span className="money font-bold text-amber-400">
                      {formatCurrency(partner.retirado)}
                    </span>
                  </div>

                  {partner.projecao !== undefined && (
                    <div className="space-y-1 border-t border-zinc-800 pt-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-500">
                          Cota projetada ({partner.percentual}%):
                        </span>
                        <span className="money text-zinc-300">
                          {formatCurrency(partner.projecao)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Saldo a retirar:</span>
                        <span
                          className={`money font-semibold ${
                            partner.saldoSocio >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {formatCurrency(partner.saldoSocio)}
                        </span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Histórico de retiradas */}
        {withdrawals.length === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="Nenhuma retirada registrada neste período"
            description="Quando algum sócio realizar uma retirada de lucro, registre clicando em + Registrar Retirada."
          />
        ) : (
          <>
            {/* Mobile cards */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {withdrawals.map((w) => (
                <article
                  key={w.id}
                  className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-zinc-100">
                        {w.nome_socio}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {formatDate(w.data_retirada)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        w.tipo_retirada === "rake" ? "success" : "warning"
                      }
                    >
                      {w.tipo_retirada === "rake"
                        ? "Saque de Rake"
                        : "Retirada Sócio"}
                    </Badge>
                  </div>

                  {w.observacoes && (
                    <p className="text-xs text-zinc-400">{w.observacoes}</p>
                  )}

                  <div className="flex items-center justify-between border-t border-zinc-800 pt-2.5">
                    <span className="money text-base font-bold text-amber-400">
                      {formatCurrency(w.valor)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDeletingItem({ type: "withdrawal", item: w })
                      }
                      className="text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Excluir</span>
                    </Button>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <th className="px-4 py-3.5">Data</th>
                      <th className="px-4 py-3.5">Origem</th>
                      <th className="px-4 py-3.5">Responsável / Sócio</th>
                      <th className="px-4 py-3.5">Observações</th>
                      <th className="px-4 py-3.5 text-right">Valor</th>
                      <th className="px-4 py-3.5">Registrado por</th>
                      <th className="px-4 py-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {withdrawals.map((w) => (
                      <tr
                        key={w.id}
                        className="transition hover:bg-zinc-800/35"
                      >
                        <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                          {formatDate(w.data_retirada)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge
                            variant={
                              w.tipo_retirada === "rake" ? "success" : "warning"
                            }
                          >
                            {w.tipo_retirada === "rake"
                              ? "Saque de Rake"
                              : "Retirada Sócio"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-semibold text-zinc-100">
                          {w.nome_socio}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-400">
                          {w.observacoes || (
                            <span className="text-zinc-600">—</span>
                          )}
                        </td>
                        <td className="money px-4 py-3 text-right font-bold text-amber-400 whitespace-nowrap">
                          {formatCurrency(w.valor)}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                          {w.createdByName || "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setDeletingItem({ type: "withdrawal", item: w })
                            }
                            aria-label={`Excluir retirada de ${w.nome_socio}`}
                            className="text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Modais */}
      <ClubAuditModal
        isOpen={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        logs={clubAuditLogs}
      />

      <ExpenseFormModal
        key={expenseModalKey}
        isOpen={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        defaultDate={todayIso}
        onSuccess={() => router.refresh()}
      />

      <WithdrawalFormModal
        key={withdrawalModalKey}
        isOpen={withdrawalModalOpen}
        onClose={() => setWithdrawalModalOpen(false)}
        managers={managers}
        defaultDate={todayIso}
        onSuccess={() => router.refresh()}
      />

      {/* Confirmação de exclusão */}
      <Modal
        isOpen={Boolean(deletingItem)}
        onClose={deletingBusy ? undefined : () => setDeletingItem(null)}
        title={
          deletingItem?.type === "expense"
            ? "Excluir despesa"
            : "Excluir retirada de sócio"
        }
        description="Esta ação remove o lançamento permanentemente e recalcula os totais."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={deletingBusy}
              onClick={() => setDeletingItem(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="md"
              loading={deletingBusy}
              onClick={handleConfirmDelete}
            >
              Confirmar Exclusão
            </Button>
          </>
        }
      >
        {deletingItem && (
          <p className="text-sm text-zinc-300">
            Deseja excluir{" "}
            <strong className="text-zinc-100">
              {deletingItem.type === "expense"
                ? deletingItem.item.descricao
                : `retirada de ${deletingItem.item.nome_socio}`}
            </strong>{" "}
            no valor de{" "}
            <strong className="money text-rose-400">
              {formatCurrency(deletingItem.item.valor)}
            </strong>
            ?
          </p>
        )}
      </Modal>
    </div>
  );
}
