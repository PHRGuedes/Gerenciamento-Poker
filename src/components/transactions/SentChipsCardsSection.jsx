"use client";

import { useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Coins,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { markEntryAsPaidAction } from "@/actions/transactions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";
import {
  DATE_FILTER_OPTIONS,
  buildSaoPauloDateFilterBounds,
  formatCurrency,
  formatDateTime,
  matchesSaoPauloDateBounds,
  toSaoPauloDateIso,
} from "@/lib/utils/formatters";

const STATUS_TABS = [
  { key: "pendente", label: "Não Pagos" },
  { key: "pago", label: "Pagos" },
  { key: "descontado_no_saque", label: "Descontados no Saque" },
  { key: "todos", label: "Todos" },
];

const PAYMENT_BADGES = {
  pendente: { label: "NÃO PAGO", variant: "danger" },
  pago: { label: "PAGO (PIX)", variant: "success" },
  descontado_no_saque: { label: "DESCONTADO NO SAQUE", variant: "warning" },
};

export function SentChipsCardsSection({ entries, onActionSuccess }) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("pendente");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("todas");
  const [dateReference, setDateReference] = useState("pagamento"); // 'pagamento' | 'envio'
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [confirmState, setConfirmState] = useState(null); // { entry, metodo: 'pix' | 'fichas' }
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  const effectiveDateReference =
    activeTab === "pendente" ? "envio" : dateReference;

  const hasFilters = search.trim() !== "" || dateFilter !== "todas";

  function resetFilters() {
    setSearch("");
    setDateFilter("todas");
    setCustomStartDate("");
    setCustomEndDate("");
  }

  const counts = useMemo(() => {
    const result = {
      pendente: 0,
      pago: 0,
      descontado_no_saque: 0,
      todos: entries.length,
    };

    entries.forEach((entry) => {
      if (entry.status_pagamento === "pendente") result.pendente += 1;
      else if (entry.status_pagamento === "pago") result.pago += 1;
      else if (entry.status_pagamento === "descontado_no_saque") {
        result.descontado_no_saque += 1;
      }
    });

    return result;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    const dateBounds = buildSaoPauloDateFilterBounds(
      dateFilter,
      customStartDate,
      customEndDate
    );

    const list = entries.filter((entry) => {
      if (activeTab !== "todos" && entry.status_pagamento !== activeTab) {
        return false;
      }

      if (dateBounds) {
        const refDate =
          effectiveDateReference === "pagamento"
            ? entry.pagamento_confirmado_at
            : entry.created_at;

        if (!refDate || !matchesSaoPauloDateBounds(refDate, dateBounds)) {
          return false;
        }
      }

      if (!query) return true;

      return (
        String(entry.player?.nick ?? "")
          .toLowerCase()
          .includes(query) ||
        String(entry.player?.nome ?? "")
          .toLowerCase()
          .includes(query) ||
        String(entry.player?.id_suprema ?? "")
          .toLowerCase()
          .includes(query)
      );
    });

    if (activeTab === "pago" || activeTab === "descontado_no_saque") {
      return [...list].sort(
        (a, b) =>
          new Date(b.pagamento_confirmado_at || b.created_at) -
          new Date(a.pagamento_confirmado_at || a.created_at)
      );
    }

    return list;
  }, [
    entries,
    activeTab,
    search,
    dateFilter,
    effectiveDateReference,
    customStartDate,
    customEndDate,
  ]);

  const filteredTotalAmount = useMemo(
    () =>
      filteredEntries.reduce(
        (sum, entry) => sum + Number(entry.valor ?? 0),
        0
      ),
    [filteredEntries]
  );

  async function handleConfirmMarkPaid() {
    if (!confirmState?.entry || submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);

    const { entry, metodo } = confirmState;

    try {
      const result = await markEntryAsPaidAction(entry.id, metodo);

      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível marcar a entrada como paga."
        );
        return;
      }

      const restante = Math.max(
        0,
        Number(entry.valor ?? 0) - Number(entry.valor_pago_ou_abatido ?? 0)
      );

      toast.success(
        metodo === "fichas"
          ? `Entrada de ${entry.player?.nick || "jogador"} quitada com FICHAS (${formatCurrency(
              restante
            )}).`
          : `Entrada de ${entry.player?.nick || "jogador"} marcada como PAGA (Pix — ${formatCurrency(
              restante
            )}).`
      );
      setConfirmState(null);
      onActionSuccess?.();
    } catch {
      toast.error("Erro inesperado ao confirmar pagamento da entrada.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const confirmingEntry = confirmState?.entry ?? null;
  const confirmingMethod = confirmState?.metodo ?? "pix";
  const confirmingRemaining = confirmingEntry
    ? Math.max(
        0,
        Number(confirmingEntry.valor ?? 0) -
          Number(confirmingEntry.valor_pago_ou_abatido ?? 0)
      )
    : 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
            Cards de Fichas Enviadas
          </h2>
          <p className="text-xs text-zinc-400">
            Acompanhe cada envio de fichas e marque como pago via Pix com 1
            clique assim que cair na conta.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filtrar por jogador..."
              aria-label="Filtrar cards de fichas enviadas por jogador"
              className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-10 pr-9 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <Select
            aria-label="Filtrar cards por data"
            value={dateFilter}
            onChange={(event) => {
              const next = event.target.value;
              setDateFilter(next);
              if (next === "custom" && !customStartDate && !customEndDate) {
                const today = toSaoPauloDateIso(new Date());
                setCustomStartDate(today);
                setCustomEndDate(today);
              }
            }}
            options={DATE_FILTER_OPTIONS}
            className="sm:w-48"
            selectClassName="bg-zinc-900"
          />

          {activeTab !== "pendente" && dateFilter !== "todas" && (
            <Select
              aria-label="Referência da data do filtro"
              value={dateReference}
              onChange={(event) => setDateReference(event.target.value)}
              options={[
                { value: "pagamento", label: "Quando foi pago" },
                { value: "envio", label: "Quando foi enviado" },
              ]}
              className="sm:w-48"
              selectClassName="bg-zinc-900"
            />
          )}
        </div>
      </div>

      {dateFilter === "custom" && (
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 sm:flex-row sm:items-end">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 sm:pb-3">
            <CalendarDays
              className="h-4 w-4 text-emerald-400"
              aria-hidden="true"
            />
            <span>
              Período (
              {effectiveDateReference === "pagamento"
                ? "data de pagamento"
                : "data de envio"}
              ):
            </span>
          </div>

          <Input
            label="De"
            type="date"
            aria-label="Data inicial dos cards"
            inputClassName="[color-scheme:dark]"
            value={customStartDate}
            onChange={(event) => setCustomStartDate(event.target.value)}
            className="sm:max-w-[180px]"
          />

          <Input
            label="Até"
            type="date"
            aria-label="Data final dos cards"
            inputClassName="[color-scheme:dark]"
            value={customEndDate}
            onChange={(event) => setCustomEndDate(event.target.value)}
            className="sm:max-w-[180px]"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filtrar fichas enviadas por status de pagamento"
          className="flex flex-wrap items-center gap-2"
        >
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab.key;
            const count = counts[tab.key] ?? 0;

            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-xs font-semibold transition ${
                  active
                    ? tab.key === "pendente"
                      ? "bg-rose-500/15 text-rose-400 ring-1 ring-inset ring-rose-500/35"
                      : "bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/35"
                    : "border border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`money rounded-full px-1.5 py-0.5 text-[11px] ${
                    active
                      ? tab.key === "pendente"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-emerald-500/20 text-emerald-300"
                      : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span>
              <strong className="text-zinc-200">{filteredEntries.length}</strong>{" "}
              card(s) • Total{" "}
              <strong className="money text-emerald-400">
                {formatCurrency(filteredTotalAmount)}
              </strong>
            </span>
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpar</span>
            </Button>
          </div>
        )}
      </div>

      {filteredEntries.length === 0 ? (
        <EmptyState
          icon={activeTab === "pendente" ? Sparkles : Coins}
          title={
            hasFilters
              ? "Nenhum card encontrado com esses filtros"
              : activeTab === "pendente"
                ? "Nenhuma ficha pendente de pagamento"
                : "Nenhuma entrada encontrada neste filtro"
          }
          description={
            hasFilters
              ? "Ajuste a busca ou o período selecionado para ver outros cards."
              : activeTab === "pendente"
                ? "Todas as entradas enviadas estão pagas ou já foram descontadas no saque."
                : "Use o botão Nova Movimentação para registrar um envio de fichas."
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Limpar filtros
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredEntries.map((entry) => {
            const valor = Number(entry.valor ?? 0);
            const abatido = Number(entry.valor_pago_ou_abatido ?? 0);
            const restante = Math.max(0, valor - abatido);
            const isPending = entry.status_pagamento === "pendente";
            const badge =
              entry.status_pagamento === "pago" &&
              entry.metodo_quitacao_card === "fichas"
                ? { label: "PAGO (FICHAS)", variant: "warning" }
                : (PAYMENT_BADGES[entry.status_pagamento] ?? {
                    label: entry.status_pagamento,
                    variant: "neutral",
                  });

            return (
              <article
                key={entry.id}
                className={`flex flex-col justify-between rounded-2xl border bg-zinc-900 p-4 transition ${
                  isPending
                    ? "border-rose-500/30 shadow-sm shadow-rose-500/5"
                    : "border-zinc-800"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-zinc-100">
                        {entry.player?.nick || "Jogador"}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {entry.player?.nome || "—"} •{" "}
                        <span className="font-mono text-zinc-500">
                          ID {entry.player?.id_suprema || "—"}
                        </span>
                      </p>
                    </div>

                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>

                  <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-zinc-500">
                        Fichas enviadas
                      </span>
                      <span className="money text-lg font-bold text-zinc-100">
                        {formatCurrency(valor)}
                      </span>
                    </div>

                    {isPending && abatido > 0 && (
                      <div className="mt-2 flex items-center justify-between border-t border-zinc-800 pt-2 text-xs">
                        <span className="text-zinc-400">
                          Já abatido: {formatCurrency(abatido)}
                        </span>
                        <span className="money font-semibold text-rose-400">
                          Restante a pagar: {formatCurrency(restante)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{formatDateTime(entry.created_at)}</span>
                    </span>

                    {entry.createdByName && (
                      <span className="truncate">
                        por {entry.createdByName}
                      </span>
                    )}
                  </div>

                  {entry.observacoes && (
                    <p className="mt-2 line-clamp-2 rounded-lg bg-zinc-950/50 px-2.5 py-1.5 text-xs text-zinc-400">
                      {entry.observacoes}
                    </p>
                  )}
                </div>

                {isPending && (
                  <div className="mt-4 grid grid-cols-1 gap-2 border-t border-zinc-800/80 pt-3 sm:grid-cols-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setConfirmState({ entry, metodo: "pix" })}
                      className="w-full"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Pago com Pix — {formatCurrency(restante)}</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setConfirmState({ entry, metodo: "fichas" })
                      }
                      className="w-full border-amber-400/35 text-amber-300 hover:border-amber-400/60 hover:bg-amber-400/10"
                    >
                      <Coins className="h-4 w-4" aria-hidden="true" />
                      <span>Pago com Fichas — {formatCurrency(restante)}</span>
                    </Button>
                  </div>
                )}

                {!isPending && entry.pagamento_confirmado_at && (
                  <p className="mt-3 border-t border-zinc-800/80 pt-2.5 text-[11px] text-zinc-500">
                    {entry.status_pagamento === "descontado_no_saque"
                      ? "Descontado em "
                      : entry.metodo_quitacao_card === "fichas"
                        ? "Pago com fichas em "
                        : "Pago em "}
                    {formatDateTime(entry.pagamento_confirmado_at)}
                    {entry.confirmedByName ? ` • ${entry.confirmedByName}` : ""}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(confirmingEntry)}
        onClose={submitting ? undefined : () => setConfirmState(null)}
        title={
          confirmingMethod === "fichas"
            ? "Confirmar pagamento com Fichas"
            : "Confirmar pagamento com Pix"
        }
        description={
          confirmingMethod === "fichas"
            ? "Quita a dívida do jogador no saldo sem somar dinheiro ao caixa Pix (devolução em fichas)."
            : "Quita o card pendente, soma o valor ao caixa real (Pix) e ao saldo do jogador."
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={submitting}
              onClick={() => setConfirmState(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={submitting}
              onClick={handleConfirmMarkPaid}
            >
              {confirmingMethod === "fichas"
                ? "Confirmar Pago com Fichas"
                : "Confirmar Pago com Pix"}
            </Button>
          </>
        }
      >
        {confirmingEntry && (
          <div className="space-y-3 text-sm">
            <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Jogador:</span>
                <span className="font-semibold text-zinc-100">
                  {confirmingEntry.player?.nick} ({confirmingEntry.player?.nome}
                  )
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Valor original do envio:</span>
                <span className="money text-zinc-200">
                  {formatCurrency(confirmingEntry.valor)}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-t border-zinc-800 pt-2">
                <span className="text-zinc-400">
                  {confirmingMethod === "fichas"
                    ? "Valor quitado com Fichas:"
                    : "Valor Pix a confirmar:"}
                </span>
                <span
                  className={`money text-base font-bold ${
                    confirmingMethod === "fichas"
                      ? "text-amber-400"
                      : "text-emerald-400"
                  }`}
                >
                  {formatCurrency(confirmingRemaining)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
