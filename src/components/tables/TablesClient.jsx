"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Banknote,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Download,
  History,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Spade,
  Trash2,
} from "lucide-react";
import { exportClosedTablesCsvDataAction } from "@/actions/export";
import { deleteWithdrawalAction } from "@/actions/finance";
import { deleteTemplateAction } from "@/actions/tables";
import { CloseTableModal } from "@/components/tables/CloseTableModal";
import { OpenTableModal } from "@/components/tables/OpenTableModal";
import { RakeWithdrawalModal } from "@/components/tables/RakeWithdrawalModal";
import { TemplateFormModal } from "@/components/tables/TemplateFormModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";
import { downloadCsv } from "@/lib/utils/export";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDuration,
} from "@/lib/utils/formatters";

const PERIOD_OPTIONS = [
  { value: "todos", label: "Período: Todos" },
  { value: "hoje", label: "Hoje" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "mes_atual", label: "Este mês" },
];

export function TablesClient({
  openTables,
  closedTables,
  closedSummary = null,
  closedPagination = null,
  closedFilters = null,
  templates,
  rakeWithdrawals = [],
  managers = [],
  features = null,
  todayIso,
  defaults,
  serverNowIso,
}) {
  const exportacaoEnabled = features?.exportacao !== false;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const [exportingCsv, setExportingCsv] = useState(false);

  const [nowTimestamp, setNowTimestamp] = useState(() =>
    new Date(serverNowIso).getTime()
  );

  // Modais
  const [openModalVisible, setOpenModalVisible] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [openModalKey, setOpenModalKey] = useState(0);

  const [closingTable, setClosingTable] = useState(null);
  const [closeModalKey, setCloseModalKey] = useState(0);

  const [templateModalVisible, setTemplateModalVisible] = useState(false);
  const [templateModalKey, setTemplateModalKey] = useState(0);

  const [deletingTemplate, setDeletingTemplate] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [rakeModalVisible, setRakeModalVisible] = useState(false);
  const [rakeModalKey, setRakeModalKey] = useState(0);
  const [deletingRakeWithdrawal, setDeletingRakeWithdrawal] = useState(null);
  const [deletingRakeBusy, setDeletingRakeBusy] = useState(false);

  const modalityFilter = closedFilters?.modalidade ?? "todas";
  const periodFilter = closedFilters?.periodo ?? "todos";

  const currentPage = closedPagination?.currentPage ?? 1;
  const totalPages = closedPagination?.totalPages ?? 1;
  const filteredClosedCount =
    closedSummary?.filteredClosedCount ??
    closedPagination?.totalCount ??
    closedTables.length;
  const pageSize = closedPagination?.pageSize ?? 30;

  useEffect(() => {
    const interval = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 30_000);

    return () => clearInterval(interval);
  }, []);

  const modalityOptions = useMemo(() => {
    const list =
      closedSummary?.modalities?.length > 0
        ? closedSummary.modalities
        : Array.from(
            new Set(closedTables.map((t) => t.modalidade).filter(Boolean))
          ).sort((a, b) => a.localeCompare(b, "pt-BR"));

    return [
      { value: "todas", label: "Modalidade: Todas" },
      ...list.map((mod) => ({ value: mod, label: mod })),
    ];
  }, [closedSummary, closedTables]);

  const filteredRakeTotal = useMemo(() => {
    if (closedSummary) {
      return Number(closedSummary.filteredRakeTotal ?? 0);
    }
    return closedTables.reduce(
      (sum, table) => sum + Number(table.rake_gerado ?? 0),
      0
    );
  }, [closedSummary, closedTables]);

  const totalClosedCount =
    closedSummary?.totalClosedCount ?? closedTables.length;

  const totalHistoricRake = useMemo(() => {
    if (closedSummary) {
      return Number(closedSummary.totalHistoricRake ?? 0);
    }
    return closedTables.reduce(
      (sum, table) => sum + Number(table.rake_gerado ?? 0),
      0
    );
  }, [closedSummary, closedTables]);

  const totalRakeSacado = useMemo(
    () =>
      rakeWithdrawals.reduce((sum, item) => sum + Number(item.valor ?? 0), 0),
    [rakeWithdrawals]
  );

  const rakeDisponivel = useMemo(
    () => Math.round((totalHistoricRake - totalRakeSacado) * 100) / 100,
    [totalHistoricRake, totalRakeSacado]
  );

  function updateHistoryQuery(updates, { resetPage = true } = {}) {
    const params = new URLSearchParams(searchParams?.toString() ?? "");

    Object.entries(updates).forEach(([key, value]) => {
      if (
        value === undefined ||
        value === null ||
        value === "" ||
        value === "todas" ||
        value === "todos"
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

  function clearHistoryFilters() {
    updateHistoryQuery({
      modalidade: null,
      periodo: null,
    });
  }

  function handleHistoryPageChange(nextPage) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) {
      return;
    }
    updateHistoryQuery({ pagina: nextPage }, { resetPage: false });
  }

  async function handleExportClosedTablesCsv() {
    setExportingCsv(true);
    try {
      const result = await exportClosedTablesCsvDataAction({
        modalidade: modalityFilter,
        periodo: periodFilter,
      });

      if (!result?.ok) {
        toast.error(result?.error || "Não foi possível exportar o CSV.");
        return;
      }

      const list = result.data ?? [];
      if (list.length === 0) {
        toast.info("Não há mesas encerradas no filtro atual para exportar.");
        return;
      }

      const headers = [
        "Mesa",
        "Modalidade",
        "Tipo de Jogo",
        "Blinds / Buy-in",
        "Cucurucho (R$)",
        "Rake (%)",
        "Rake Gerado (R$)",
        "Abertura",
        "Fechamento",
        "Duração",
        "Abriu",
        "Fechou",
        "Obs. Fechamento",
      ];
      const rows = list.map((table) => [
        table.nome_mesa || "",
        table.modalidade || "",
        table.tipo_jogo || "",
        table.blinds_ou_buyin || "",
        Number(table.cucurucho_valor ?? 0).toFixed(2).replace(".", ","),
        Number(table.rake_percent ?? 0).toFixed(2).replace(".", ","),
        Number(table.rake_gerado ?? 0).toFixed(2).replace(".", ","),
        formatDateTime(table.opened_at),
        formatDateTime(table.closed_at),
        formatDuration(table.opened_at, table.closed_at),
        table.openedByName || "",
        table.closedByName || "",
        table.observacoes_fechamento || "",
      ]);

      downloadCsv("mesas-encerradas.csv", headers, rows);
      toast.success(`CSV exportado (${list.length} mesas)!`);
    } finally {
      setExportingCsv(false);
    }
  }

  function handleOpenNewTable(template = null) {
    setSelectedTemplate(template);
    setOpenModalKey((prev) => prev + 1);
    setOpenModalVisible(true);
  }

  function handleOpenCloseTable(table) {
    setClosingTable(table);
    setCloseModalKey((prev) => prev + 1);
  }

  function handleOpenNewTemplate() {
    setTemplateModalKey((prev) => prev + 1);
    setTemplateModalVisible(true);
  }

  function handleOpenRakeWithdrawal() {
    setRakeModalKey((prev) => prev + 1);
    setRakeModalVisible(true);
  }

  async function handleConfirmDeleteRakeWithdrawal() {
    if (!deletingRakeWithdrawal) return;
    setDeletingRakeBusy(true);

    try {
      const result = await deleteWithdrawalAction(deletingRakeWithdrawal.id);
      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível excluir o saque de rake."
        );
        return;
      }

      toast.success("Saque de rake excluído com sucesso.");
      setDeletingRakeWithdrawal(null);
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao excluir saque de rake.");
    } finally {
      setDeletingRakeBusy(false);
    }
  }

  async function handleConfirmDeleteTemplate() {
    if (!deletingTemplate) return;
    setDeletingBusy(true);

    try {
      const result = await deleteTemplateAction(deletingTemplate.id);
      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível excluir o modelo de mesa."
        );
        return;
      }

      toast.success(
        `Modelo "${deletingTemplate.nome_modelo}" excluído com sucesso.`
      );
      setDeletingTemplate(null);
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao excluir modelo.");
    } finally {
      setDeletingBusy(false);
    }
  }

  const hasHistoryFilters =
    modalityFilter !== "todas" || periodFilter !== "todos";

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Mesas e Rake
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Abra mesas em 1 clique com modelos salvos e registre o rake gerado no
            fechamento na Suprema.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={handleOpenRakeWithdrawal}
            className="flex-1 border-emerald-500/35 text-emerald-400 hover:border-emerald-500/60 hover:bg-emerald-500/10 sm:flex-initial"
          >
            <Banknote className="h-4 w-4" aria-hidden="true" />
            <span>Sacar Rake</span>
          </Button>

          <Button
            variant="secondary"
            size="md"
            onClick={handleOpenNewTemplate}
            className="flex-1 sm:flex-initial"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Modelo</span>
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={() => handleOpenNewTable(null)}
            className="flex-1 sm:flex-initial"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Abrir Nova Mesa</span>
          </Button>
        </div>
      </header>

      {/* Resumo superior */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Mesas Abertas Agora
            </p>
            <p
              className={`money mt-1 text-2xl font-bold ${
                openTables.length > 0 ? "text-amber-400" : "text-zinc-200"
              }`}
            >
              {openTables.length}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Modelos Salvos (Presets)
            </p>
            <p className="money mt-1 text-2xl font-bold text-zinc-100">
              {templates.length}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Rake Total Apurado ({totalClosedCount} mesas)
            </p>
            <p className="money mt-1 text-2xl font-bold text-emerald-400">
              {formatCurrency(totalHistoricRake)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-zinc-400">
                  Rake Disponível para Saque
                </p>
                <p
                  className={`money mt-1 text-2xl font-bold ${
                    rakeDisponivel > 0
                      ? "text-emerald-400"
                      : rakeDisponivel < 0
                        ? "text-rose-400"
                        : "text-zinc-200"
                  }`}
                >
                  {formatCurrency(rakeDisponivel)}
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Já sacado:{" "}
                  <span className="money text-amber-400">
                    {formatCurrency(totalRakeSacado)}
                  </span>
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SEÇÃO 1: Mesas Abertas Agora */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3" aria-hidden="true">
              {openTables.length > 0 && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-3 w-3 rounded-full ${
                  openTables.length > 0 ? "bg-amber-400" : "bg-zinc-600"
                }`}
              />
            </span>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
              Mesas Abertas Agora
            </h2>
          </div>

          {openTables.length > 0 && (
            <Badge variant="warning">{openTables.length} em andamento</Badge>
          )}
        </div>

        {openTables.length === 0 ? (
          <EmptyState
            icon={Spade}
            title="Nenhuma mesa aberta no momento"
            description="Abra uma mesa personalizada ou utilize um dos modelos salvos abaixo com 1 clique."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleOpenNewTable(null)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Abrir Mesa Agora</span>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {openTables.map((table) => (
              <article
                key={table.id}
                className="flex flex-col justify-between rounded-2xl border border-amber-400/35 bg-zinc-900 p-5 shadow-lg shadow-amber-400/5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-emerald-400"
                          aria-hidden="true"
                        />
                        <h3 className="truncate text-base font-bold text-zinc-100">
                          {table.nome_mesa}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs font-medium text-zinc-400">
                        {table.modalidade} • {table.tipo_jogo}
                      </p>
                    </div>

                    <Badge variant="warning">Aberta</Badge>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 p-3 text-xs">
                    <div>
                      <p className="text-zinc-500">Blinds / Buy-in</p>
                      <p className="mt-0.5 font-semibold text-zinc-100">
                        {table.blinds_ou_buyin}
                      </p>
                    </div>

                    <div>
                      <p className="text-zinc-500">Cucurucho</p>
                      <p className="money mt-0.5 font-semibold text-zinc-200">
                        {formatCurrency(table.cucurucho_valor)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-zinc-500">Rake %</p>
                      <p className="money mt-0.5 font-semibold text-emerald-400">
                        {Number(table.rake_percent).toFixed(2)}%
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                    <span>Abertura: {formatDateTime(table.opened_at)}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{formatDuration(table.opened_at, nowTimestamp)}</span>
                    </span>
                  </div>

                  {table.openedByName && (
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Aberta por {table.openedByName}
                    </p>
                  )}

                  {table.observacoes_abertura && (
                    <p className="mt-2.5 line-clamp-2 rounded-lg bg-zinc-950/60 px-3 py-2 text-xs text-zinc-400">
                      {table.observacoes_abertura}
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-zinc-800 pt-3.5">
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => handleOpenCloseTable(table)}
                    className="w-full"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Fechar Mesa</span>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* SEÇÃO 2: Modelos de Mesa Salvos (Templates) */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Modelos de Mesa Salvos (Templates)
              </h2>
              <p className="text-xs text-zinc-400">
                Presets prontos para iniciar mesas recorrentes sem redigitar
                blinds e taxas.
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleOpenNewTemplate}
            className="self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Criar Novo Modelo</span>
          </Button>
        </div>

        {templates.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Nenhum modelo salvo"
            description="Crie presets para abrir mesas Texas ou Omaha em 1 clique."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={handleOpenNewTemplate}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Criar Modelo</span>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((template) => (
              <article
                key={template.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900 p-4 transition hover:border-zinc-700"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-zinc-100">
                        {template.nome_modelo}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {template.modalidade} • {template.tipo_jogo}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeletingTemplate(template)}
                      title={`Excluir modelo ${template.nome_modelo}`}
                      aria-label={`Excluir modelo ${template.nome_modelo}`}
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="neutral">
                      Blinds: {template.blinds_ou_buyin}
                    </Badge>
                    <Badge variant="neutral" className="money">
                      Cucurucho {formatCurrency(template.cucurucho_valor)}
                    </Badge>
                    <Badge variant="success" className="money">
                      Rake {Number(template.rake_percent).toFixed(1)}%
                    </Badge>
                  </div>

                  {template.observacoes && (
                    <p className="mt-2.5 line-clamp-2 text-xs text-zinc-500">
                      {template.observacoes}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-800/80">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenNewTable(template)}
                    className="w-full border-emerald-500/30 text-emerald-400 hover:border-emerald-500/50 hover:bg-emerald-500/10"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Abrir com este Modelo</span>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* SEÇÃO 3: Histórico de Mesas Encerradas */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Histórico de Mesas Encerradas
              </h2>
              <p className="text-xs text-zinc-400">
                Sessões concluídas com duração apurada e rake registrado
                manualmente.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select
              aria-label="Filtrar histórico por modalidade"
              options={modalityOptions}
              value={modalityFilter}
              onChange={(event) =>
                updateHistoryQuery({ modalidade: event.target.value })
              }
              className="sm:w-48"
            />

            <Select
              aria-label="Filtrar histórico por período"
              options={PERIOD_OPTIONS}
              value={periodFilter}
              onChange={(event) =>
                updateHistoryQuery({ periodo: event.target.value })
              }
              className="sm:w-48"
            />

            {exportacaoEnabled && (
              <Button
                variant="secondary"
                size="sm"
                loading={exportingCsv}
                onClick={handleExportClosedTablesCsv}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exportar CSV</span>
              </Button>
            )}

            {hasHistoryFilters && (
              <Button variant="ghost" size="sm" onClick={clearHistoryFilters}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Limpar</span>
              </Button>
            )}
          </div>
        </div>

        {/* Totalizador de Rake do filtro atual */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 px-5 py-3.5">
          <div className="text-sm text-zinc-300">
            <span className="font-semibold text-zinc-100">
              {filteredClosedCount}
            </span>{" "}
            mesa(s) encerrada(s) encontrada(s)
            {hasHistoryFilters ? " no filtro atual" : ""}
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-xs uppercase tracking-wider text-zinc-400">
              Rake do filtro:
            </span>
            <span className="money text-xl font-bold text-emerald-400">
              {formatCurrency(filteredRakeTotal)}
            </span>
          </div>
        </div>

        {closedTables.length === 0 ? (
          <EmptyState
            icon={History}
            title={
              hasHistoryFilters
                ? "Nenhuma mesa encerrada encontrada neste filtro"
                : "Nenhuma mesa encerrada ainda"
            }
            description={
              hasHistoryFilters
                ? "Altere ou limpe os filtros de modalidade e período para visualizar outras sessões."
                : "Assim que uma mesa aberta for encerrada com o valor de rake, ela aparecerá aqui."
            }
            action={
              hasHistoryFilters ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={clearHistoryFilters}
                >
                  Limpar filtros
                </Button>
              ) : null
            }
          />
        ) : (
          <div className={`space-y-4 transition-opacity ${isPending ? "opacity-60" : ""}`}>
            {/* Cards mobile (< md) */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {closedTables.map((table) => (
                <article
                  key={table.id}
                  className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-zinc-100">
                        {table.nome_mesa}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {table.modalidade} • {table.tipo_jogo} (
                        {table.blinds_ou_buyin})
                      </p>
                    </div>
                    <Badge variant="success">Encerrada</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
                    <div>
                      <p className="text-zinc-500">Duração</p>
                      <p className="mt-0.5 font-semibold text-zinc-200">
                        {formatDuration(table.opened_at, table.closed_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-zinc-500">Rake Gerado</p>
                      <p className="money mt-0.5 text-base font-bold text-emerald-400">
                        {formatCurrency(table.rake_gerado)}
                      </p>
                    </div>
                  </div>

                  {table.observacoes_fechamento && (
                    <p className="text-xs text-zinc-400">
                      {table.observacoes_fechamento}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span>
                      Fechada em {formatDateTime(table.closed_at)}
                    </span>
                    <span>
                      Abriu: {table.openedByName || "—"} • Fechou:{" "}
                      {table.closedByName || "—"}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {/* Tabela desktop (>= md) */}
            <div className="hidden overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <th className="px-4 py-3.5">Mesa</th>
                      <th className="px-4 py-3.5">Modalidade / Blinds</th>
                      <th className="px-4 py-3.5">Abertura / Fechamento</th>
                      <th className="px-4 py-3.5 text-center">Duração</th>
                      <th className="px-4 py-3.5 text-right">Rake Gerado</th>
                      <th className="px-4 py-3.5">Obs. Fechamento</th>
                      <th className="px-4 py-3.5">Gestores</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-zinc-800/80">
                    {closedTables.map((table) => (
                      <tr
                        key={table.id}
                        className="transition hover:bg-zinc-800/35"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-zinc-100">
                            {table.nome_mesa}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {table.tipo_jogo} • Cucurucho{" "}
                            <span className="money">
                              {formatCurrency(table.cucurucho_valor)}
                            </span>
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="font-medium text-zinc-200">
                            {table.modalidade}
                          </p>
                          <p className="text-xs text-zinc-400">
                            {table.blinds_ou_buyin}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-zinc-400 whitespace-nowrap">
                          <p>Abriu: {formatDateTime(table.opened_at)}</p>
                          <p className="text-zinc-500">
                            Fechou: {formatDateTime(table.closed_at)}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-center whitespace-nowrap">
                          <Badge variant="neutral">
                            {formatDuration(table.opened_at, table.closed_at)}
                          </Badge>
                        </td>

                        <td className="money px-4 py-3.5 text-right text-base font-bold text-emerald-400 whitespace-nowrap">
                          {formatCurrency(table.rake_gerado)}
                        </td>

                        <td className="px-4 py-3.5 text-xs text-zinc-400">
                          {table.observacoes_fechamento ? (
                            <p className="max-w-[220px] line-clamp-2">
                              {table.observacoes_fechamento}
                            </p>
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-xs text-zinc-400 whitespace-nowrap">
                          <p>Abriu: {table.openedByName || "—"}</p>
                          <p className="text-zinc-500">
                            Fechou: {table.closedByName || "—"}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalCount={filteredClosedCount}
              pageSize={pageSize}
              itemLabel="mesas encerradas"
              isPending={isPending}
              onPageChange={handleHistoryPageChange}
            />
          </div>
        )}
      </section>

      {/* SEÇÃO 4: Histórico de Saques de Rake */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Histórico de Saques de Rake
              </h2>
              <p className="text-xs text-zinc-400">
                Retiradas identificadas como Saque de Rake (também registradas no
                Financeiro).
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleOpenRakeWithdrawal}
            className="self-start sm:self-auto"
          >
            <Banknote className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Sacar Rake</span>
          </Button>
        </div>

        {rakeWithdrawals.length === 0 ? (
          <EmptyState
            icon={Banknote}
            title="Nenhum saque de rake registrado"
            description="Quando retirar valores do rake apurado, clique em Sacar Rake para manter o histórico separado."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="px-4 py-3.5">Data</th>
                    <th className="px-4 py-3.5">Tipo</th>
                    <th className="px-4 py-3.5">Responsável</th>
                    <th className="px-4 py-3.5">Observações</th>
                    <th className="px-4 py-3.5 text-right">Valor Sacado</th>
                    <th className="px-4 py-3.5">Registrado por</th>
                    <th className="px-4 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {rakeWithdrawals.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-zinc-800/35"
                    >
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-400">
                        {formatDate(item.data_retirada)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge variant="success">Saque de Rake</Badge>
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-100">
                        {item.nome_socio}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400">
                        {item.observacoes || (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="money px-4 py-3 text-right font-bold whitespace-nowrap text-amber-400">
                        {formatCurrency(item.valor)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-400">
                        {item.createdByName || "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletingRakeWithdrawal(item)}
                          aria-label={`Excluir saque de rake de ${item.nome_socio}`}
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
        )}
      </section>

      {/* Modais */}
      <RakeWithdrawalModal
        key={rakeModalKey}
        isOpen={rakeModalVisible}
        onClose={() => setRakeModalVisible(false)}
        managers={managers}
        defaultDate={todayIso}
        rakeTotal={totalHistoricRake}
        rakeSacado={totalRakeSacado}
        rakeDisponivel={rakeDisponivel}
        onSuccess={() => router.refresh()}
      />

      <Modal
        isOpen={Boolean(deletingRakeWithdrawal)}
        onClose={
          deletingRakeBusy ? undefined : () => setDeletingRakeWithdrawal(null)
        }
        title="Excluir saque de rake"
        description="Esta ação remove o saque de rake e atualiza o rake disponível e o Financeiro."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={deletingRakeBusy}
              onClick={() => setDeletingRakeWithdrawal(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="md"
              loading={deletingRakeBusy}
              onClick={handleConfirmDeleteRakeWithdrawal}
            >
              Excluir Saque
            </Button>
          </>
        }
      >
        {deletingRakeWithdrawal && (
          <p className="text-sm text-zinc-300">
            Deseja excluir o saque de rake de{" "}
            <strong className="money text-amber-400">
              {formatCurrency(deletingRakeWithdrawal.valor)}
            </strong>{" "}
            registrado para{" "}
            <strong className="text-zinc-100">
              {deletingRakeWithdrawal.nome_socio}
            </strong>
            ?
          </p>
        )}
      </Modal>

      <OpenTableModal
        key={openModalKey}
        isOpen={openModalVisible}
        onClose={() => setOpenModalVisible(false)}
        templates={templates}
        initialTemplate={selectedTemplate}
        defaults={defaults}
        onSuccess={() => router.refresh()}
      />

      <CloseTableModal
        key={closeModalKey}
        isOpen={Boolean(closingTable)}
        onClose={() => setClosingTable(null)}
        table={closingTable}
        onSuccess={() => router.refresh()}
      />

      <TemplateFormModal
        key={templateModalKey}
        isOpen={templateModalVisible}
        onClose={() => setTemplateModalVisible(false)}
        defaults={defaults}
        onSuccess={() => router.refresh()}
      />

      {/* Modal de confirmação para excluir modelo */}
      <Modal
        isOpen={Boolean(deletingTemplate)}
        onClose={deletingBusy ? undefined : () => setDeletingTemplate(null)}
        title="Excluir modelo de mesa"
        description="As mesas já abertas ou encerradas anteriormente não serão afetadas."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={deletingBusy}
              onClick={() => setDeletingTemplate(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="md"
              loading={deletingBusy}
              onClick={handleConfirmDeleteTemplate}
            >
              Excluir Modelo
            </Button>
          </>
        }
      >
        {deletingTemplate && (
          <p className="text-sm text-zinc-300">
            Deseja realmente excluir o modelo{" "}
            <strong className="text-zinc-100">
              {deletingTemplate.nome_modelo}
            </strong>{" "}
            ({deletingTemplate.modalidade} • {deletingTemplate.blinds_ou_buyin})?
          </p>
        )}
      </Modal>
    </div>
  );
}
