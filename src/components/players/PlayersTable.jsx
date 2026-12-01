"use client";

import { useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Pencil,
  Phone,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/utils/formatters";

const FUNCTION_META = {
  gestor: { label: "Gestor", variant: "success" },
  socio_gestor: { label: "Sócio-Gestor", variant: "warning" },
  jogador: { label: "Jogador", variant: "neutral" },
};

function getBalanceToneClass(saldo) {
  const numeric = Number(saldo ?? 0);
  if (numeric < 0) return "text-rose-400";
  if (numeric > 0) return "text-emerald-400";
  return "text-zinc-300";
}

export function PlayersTable({
  players,
  togglingPlayerId,
  hasActiveFilters,
  onResetFilters,
  onEdit,
  onViewDetails,
  onToggleStatus,
}) {
  const [copiedId, setCopiedId] = useState(null);
  const toast = useToast();

  async function handleCopySupremaId(idSuprema) {
    try {
      await navigator.clipboard.writeText(String(idSuprema));
      setCopiedId(idSuprema);
      toast.success(`ID Suprema ${idSuprema} copiado!`);
      setTimeout(() => {
        setCopiedId((current) => (current === idSuprema ? null : current));
      }, 2000);
    } catch {
      toast.error("Não foi possível copiar o ID Suprema.");
    }
  }

  if (!players.length) {
    return (
      <EmptyState
        icon={Users}
        title={
          hasActiveFilters
            ? "Nenhum jogador encontrado com os filtros atuais"
            : "Nenhum jogador cadastrado ainda"
        }
        description={
          hasActiveFilters
            ? "Tente buscar por outro nome, nick ou ID Suprema, ou limpe o filtro selecionado."
            : "Clique em Novo Jogador para cadastrar o primeiro membro do Clube do Ph."
        }
        action={
          hasActiveFilters ? (
            <Button variant="secondary" size="sm" onClick={onResetFilters}>
              Limpar filtros
            </Button>
          ) : null
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Visualização em cards para Mobile (< md) */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {players.map((player) => {
          const fnMeta = FUNCTION_META[player.funcao] ?? FUNCTION_META.jogador;
          const isToggling = togglingPlayerId === player.id;
          const saldo = Number(player.saldo_atual ?? 0);

          return (
            <article
              key={player.id}
              className={`rounded-2xl border bg-zinc-900 p-4 transition ${
                player.ativo
                  ? "border-zinc-800"
                  : "border-zinc-800/70 opacity-75"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-zinc-100">
                    {player.nick}
                  </p>
                  <p className="truncate text-sm text-zinc-400">
                    {player.nome}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant={player.ativo ? "success" : "danger"}>
                    {player.ativo ? "Ativo" : "Bloqueado"}
                  </Badge>
                  <Badge variant={fnMeta.variant}>{fnMeta.label}</Badge>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <button
                  type="button"
                  onClick={() => handleCopySupremaId(player.id_suprema)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-400"
                >
                  <span>ID {player.id_suprema}</span>
                  {copiedId === player.id_suprema ? (
                    <Check
                      className="h-3.5 w-3.5 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                  )}
                </button>

                {player.telefone && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-300">
                    <Phone className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                    <span>{player.telefone}</span>
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Qtde de Fichas
                  </p>
                  <p className="money mt-0.5 text-sm font-semibold text-zinc-200">
                    {formatCurrency(player.total_fichas ?? 0)}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {(player.qtd_entradas ?? 0) === 0
                      ? "Sem envios"
                      : (player.qtd_entradas ?? 0) === 1
                        ? "1 envio"
                        : `${player.qtd_entradas} envios`}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Saldo Atual
                  </p>
                  <p
                    className={`money mt-0.5 text-sm font-bold ${getBalanceToneClass(
                      saldo
                    )}`}
                  >
                    {formatCurrency(saldo)}
                  </p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onViewDetails(player)}
                  className="col-span-2"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>Ver Extrato / WhatsApp</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onEdit(player)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Editar</span>
                </Button>

                <Button
                  variant={player.ativo ? "ghost" : "secondary"}
                  size="sm"
                  loading={isToggling}
                  onClick={() => onToggleStatus(player)}
                  className={
                    player.ativo
                      ? "border border-zinc-800 text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                      : "text-emerald-400"
                  }
                >
                  {player.ativo ? (
                    <>
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Bloquear</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ativar</span>
                    </>
                  )}
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Visualização em Tabela para Desktop (>= md) */}
      <div className="hidden overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <th className="px-5 py-3.5">Nick / Nome</th>
                <th className="px-4 py-3.5">ID Suprema</th>
                <th className="px-4 py-3.5">Telefone</th>
                <th className="px-4 py-3.5">Função</th>
                <th className="px-4 py-3.5 text-right">Qtde de Fichas</th>
                <th className="px-4 py-3.5 text-right">Saldo Atual</th>
                <th className="px-4 py-3.5 text-center">Status</th>
                <th className="px-5 py-3.5 text-right">Ações</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-zinc-800/80">
              {players.map((player) => {
                const fnMeta =
                  FUNCTION_META[player.funcao] ?? FUNCTION_META.jogador;
                const isToggling = togglingPlayerId === player.id;
                const saldo = Number(player.saldo_atual ?? 0);

                return (
                  <tr
                    key={player.id}
                    className={`transition hover:bg-zinc-800/35 ${
                      player.ativo ? "" : "opacity-65"
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-zinc-100">
                        {player.nick}
                      </p>
                      <p className="text-xs text-zinc-400">{player.nome}</p>
                    </td>

                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleCopySupremaId(player.id_suprema)}
                        title="Copiar ID Suprema"
                        aria-label={`Copiar ID Suprema ${player.id_suprema}`}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-xs text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-400"
                      >
                        <span>{player.id_suprema}</span>
                        {copiedId === player.id_suprema ? (
                          <Check
                            className="h-3.5 w-3.5 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy
                            className="h-3.5 w-3.5 text-zinc-500"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </td>

                    <td className="px-4 py-3.5 text-zinc-300 whitespace-nowrap">
                      {player.telefone || (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <Badge variant={fnMeta.variant}>{fnMeta.label}</Badge>
                    </td>

                    <td className="money px-4 py-3.5 text-right font-medium text-zinc-200 whitespace-nowrap">
                      <p>{formatCurrency(player.total_fichas ?? 0)}</p>
                      <p className="text-[11px] font-normal text-zinc-500">
                        {(player.qtd_entradas ?? 0) === 0
                          ? "Sem envios"
                          : (player.qtd_entradas ?? 0) === 1
                            ? "1 envio"
                            : `${player.qtd_entradas} envios`}
                      </p>
                    </td>

                    <td
                      className={`money px-4 py-3.5 text-right font-bold whitespace-nowrap ${getBalanceToneClass(
                        saldo
                      )}`}
                    >
                      {formatCurrency(saldo)}
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <Badge variant={player.ativo ? "success" : "danger"}>
                        {player.ativo ? "Ativo" : "Bloqueado"}
                      </Badge>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onViewDetails(player)}
                          title="Ver Extrato e WhatsApp"
                          aria-label={`Ver extrato e WhatsApp de ${player.nick}`}
                          className="text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                        >
                          <FileText className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden xl:inline">Extrato</span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onEdit(player)}
                          title="Editar jogador"
                          aria-label={`Editar jogador ${player.nick}`}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden xl:inline">Editar</span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          loading={isToggling}
                          onClick={() => onToggleStatus(player)}
                          title={
                            player.ativo
                              ? "Bloquear jogador"
                              : "Ativar jogador"
                          }
                          aria-label={`${
                            player.ativo ? "Bloquear" : "Ativar"
                          } jogador ${player.nick}`}
                          className={
                            player.ativo
                              ? "text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                              : "text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                          }
                        >
                          {player.ativo ? (
                            <Ban className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <CheckCircle2
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          )}
                          <span className="hidden xl:inline">
                            {player.ativo ? "Bloquear" : "Ativar"}
                          </span>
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
    </div>
  );
}
