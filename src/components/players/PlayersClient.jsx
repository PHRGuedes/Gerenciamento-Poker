"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { togglePlayerStatusAction } from "@/actions/players";
import { PlayerDetailDrawer } from "@/components/players/PlayerDetailDrawer";
import { PlayerFormModal } from "@/components/players/PlayerFormModal";
import { PlayersHeader } from "@/components/players/PlayersHeader";
import { PlayersTable } from "@/components/players/PlayersTable";
import { Card, CardContent } from "@/components/ui/Card";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/utils/formatters";

const VALID_FILTERS = new Set(["todos", "ativos", "fiado_aberto", "bloqueados"]);

export function PlayersClient({
  initialPlayers,
  clubSettings,
  initialStatusFilter = "todos",
}) {
  const router = useRouter();
  const toast = useToast();

  const [players, setPlayers] = useState(initialPlayers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(() =>
    VALID_FILTERS.has(initialStatusFilter) ? initialStatusFilter : "todos"
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [formSessionKey, setFormSessionKey] = useState(0);

  const [detailPlayer, setDetailPlayer] = useState(null);
  const [togglingPlayerId, setTogglingPlayerId] = useState(null);

  const stats = useMemo(() => {
    let ativos = 0;
    let bloqueados = 0;
    let fiadoAbertoCount = 0;
    let fiadoAbertoTotal = 0;

    players.forEach((player) => {
      if (player.ativo) {
        ativos += 1;
      } else {
        bloqueados += 1;
      }

      const saldo = Number(player.saldo_atual ?? 0);
      if (saldo < 0) {
        fiadoAbertoCount += 1;
        fiadoAbertoTotal += Math.abs(saldo);
      }
    });

    return {
      todos: players.length,
      ativos,
      bloqueados,
      fiado_aberto: fiadoAbertoCount,
      fiadoAbertoTotal,
    };
  }, [players]);

  const filteredPlayers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return players.filter((player) => {
      const saldo = Number(player.saldo_atual ?? 0);

      if (statusFilter === "ativos" && !player.ativo) return false;
      if (statusFilter === "bloqueados" && player.ativo) return false;
      if (statusFilter === "fiado_aberto" && !(saldo < 0)) return false;

      if (!query) return true;

      return (
        String(player.nome ?? "")
          .toLowerCase()
          .includes(query) ||
        String(player.nick ?? "")
          .toLowerCase()
          .includes(query) ||
        String(player.id_suprema ?? "")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [players, search, statusFilter]);

  function handleOpenCreate() {
    setEditingPlayer(null);
    setFormSessionKey((prev) => prev + 1);
    setIsFormOpen(true);
  }

  function handleOpenEdit(player) {
    setEditingPlayer(player);
    setFormSessionKey((prev) => prev + 1);
    setIsFormOpen(true);
  }

  function handleFormSuccess(savedPlayer, isEditing) {
    setPlayers((prev) => {
      const next = isEditing
        ? prev.map((item) =>
            item.id === savedPlayer.id
              ? {
                  ...savedPlayer,
                  total_fichas: item.total_fichas ?? 0,
                  qtd_entradas: item.qtd_entradas ?? 0,
                  total_sacado: item.total_sacado ?? 0,
                }
              : item
          )
        : [{ ...savedPlayer, total_fichas: 0, qtd_entradas: 0, total_sacado: 0 }, ...prev];

      return next.sort((a, b) => {
        if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
        return String(a.nick).localeCompare(String(b.nick), "pt-BR");
      });
    });

    if (detailPlayer?.id === savedPlayer.id) {
      setDetailPlayer(savedPlayer);
    }

    router.refresh();
  }

  async function handleToggleStatus(player) {
    const nextStatus = !player.ativo;
    setTogglingPlayerId(player.id);

    try {
      const result = await togglePlayerStatusAction(player.id, nextStatus);

      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível alterar o status do jogador."
        );
        return;
      }

      setPlayers((prev) =>
        prev.map((item) => (item.id === player.id ? result.data : item))
      );

      if (detailPlayer?.id === player.id) {
        setDetailPlayer(result.data);
      }

      toast.success(
        nextStatus
          ? `Jogador "${player.nick}" reativado com sucesso.`
          : `Jogador "${player.nick}" bloqueado com sucesso.`
      );
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao atualizar status do jogador.");
    } finally {
      setTogglingPlayerId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PlayersHeader
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        counts={stats}
        onCreateClick={handleOpenCreate}
      />

      {/* Cartões de resumo rápido */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Total de Jogadores
            </p>
            <p className="money mt-1 text-2xl font-bold text-zinc-100">
              {stats.todos}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">Ativos no Clube</p>
            <p className="money mt-1 text-2xl font-bold text-emerald-400">
              {stats.ativos}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Com Fiado Aberto
            </p>
            <p
              className={`money mt-1 text-2xl font-bold ${
                stats.fiado_aberto > 0 ? "text-amber-400" : "text-zinc-300"
              }`}
            >
              {stats.fiado_aberto}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Total Fiado a Receber
            </p>
            <p
              className={`money mt-1 text-2xl font-bold ${
                stats.fiadoAbertoTotal > 0 ? "text-rose-400" : "text-zinc-300"
              }`}
            >
              {formatCurrency(stats.fiadoAbertoTotal)}
            </p>
          </CardContent>
        </Card>
      </div>

      <PlayersTable
        players={filteredPlayers}
        togglingPlayerId={togglingPlayerId}
        hasActiveFilters={Boolean(search.trim()) || statusFilter !== "todos"}
        onResetFilters={() => {
          setSearch("");
          setStatusFilter("todos");
        }}
        onEdit={handleOpenEdit}
        onViewDetails={(player) => setDetailPlayer(player)}
        onToggleStatus={handleToggleStatus}
      />

      <PlayerFormModal
        key={formSessionKey}
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        player={editingPlayer}
        onSuccess={handleFormSuccess}
      />

      <PlayerDetailDrawer
        key={detailPlayer?.id ?? "closed"}
        isOpen={Boolean(detailPlayer)}
        onClose={() => setDetailPlayer(null)}
        player={detailPlayer}
        clubSettings={clubSettings}
      />
    </div>
  );
}
