"use client";

import { Download, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

const FILTER_OPTIONS = [
  { key: "todos", label: "Todos" },
  { key: "ativos", label: "Ativos" },
  { key: "fiado_aberto", label: "Com Fiado Aberto" },
  { key: "bloqueados", label: "Bloqueados" },
];

export function PlayersHeader({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  counts,
  onCreateClick,
  onExportCsv,
  fiadoEnabled = true,
  exportacaoEnabled = true,
}) {
  const visibleFilters = fiadoEnabled
    ? FILTER_OPTIONS
    : FILTER_OPTIONS.filter((opt) => opt.key !== "fiado_aberto");

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Jogadores
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            CRM do clube, acompanhamento de saldo e envio de extrato via
            WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {exportacaoEnabled && onExportCsv && (
            <Button variant="secondary" size="md" onClick={onExportCsv}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Exportar CSV</span>
            </Button>
          )}

          <Button
            variant="primary"
            size="md"
            onClick={onCreateClick}
            className="w-full shrink-0 sm:w-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Jogador</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Buscar por Nome, Nick ou ID Suprema..."
            aria-label="Buscar jogador por nome, nick ou ID Suprema"
            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-10 pr-10 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Filtrar jogadores por status"
          className="flex flex-wrap items-center gap-2"
        >
          {visibleFilters.map((option) => {
            const active = statusFilter === option.key;
            const count = counts?.[option.key] ?? 0;

            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusFilterChange(option.key)}
                className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/35"
                    : "border border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                <span>{option.label}</span>
                <span
                  className={`money rounded-full px-1.5 py-0.5 text-[11px] ${
                    active
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
