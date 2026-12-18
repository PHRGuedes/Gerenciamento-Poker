"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  Plus,
  Search,
  Settings2,
  Spade,
  Users,
} from "lucide-react";
import {
  selectActiveClubAction,
  toggleClubStatusAction,
} from "@/actions/hub";
import { ClubFormModal } from "@/components/hub/ClubFormModal";
import { ClubManagersModal } from "@/components/hub/ClubManagersModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { CLUB_FEATURES_META, getClubTheme } from "@/lib/clubs/theme";

const TIPO_LABELS = {
  online: "Online",
  fisica: "Casa Física",
  hibrida: "Híbrida",
};

const PLANO_LABELS = {
  basico: "Básico",
  completo: "Completo",
  personalizado: "Personalizado",
};

export function HubClient({
  clubs,
  profiles,
  invitations,
  activeClubId,
  currentUserId,
}) {
  const router = useRouter();
  const toast = useToast();
  const [enteringClubId, setEnteringClubId] = useState(null);
  const [switching, startSwitching] = useTransition();

  const [search, setSearch] = useState("");
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingClub, setEditingClub] = useState(null);
  const [formKey, setFormKey] = useState(0);

  const [managersClub, setManagersClub] = useState(null);
  const [togglingClubId, setTogglingClubId] = useState(null);

  const summary = useMemo(() => {
    let activeCount = 0;
    let totalPlayers = 0;
    let totalOpenTables = 0;

    clubs.forEach((c) => {
      if (c.ativo) activeCount += 1;
      totalPlayers += Number(c.playersCount ?? 0);
      totalOpenTables += Number(c.openTablesCount ?? 0);
    });

    return {
      totalClubs: clubs.length,
      activeCount,
      totalPlayers,
      totalOpenTables,
    };
  }, [clubs]);

  const filteredClubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clubs;
    return clubs.filter(
      (c) =>
        String(c.nome ?? "").toLowerCase().includes(q) ||
        String(c.plataforma ?? "").toLowerCase().includes(q) ||
        String(c.id_suprema ?? "").toLowerCase().includes(q)
    );
  }, [clubs, search]);

  function handleEnterClub(clubId) {
    setEnteringClubId(clubId);
    startSwitching(async () => {
      await selectActiveClubAction(clubId, "/dashboard");
    });
  }

  async function handleToggleStatus(club) {
    setTogglingClubId(club.id);
    try {
      const result = await toggleClubStatusAction(club.id, !club.ativo);
      if (!result?.ok) {
        toast.error(result?.error || "Não foi possível alterar o status.");
        return;
      }
      toast.success(
        !club.ativo
          ? `Casa "${club.nome}" ativada.`
          : `Casa "${club.nome}" desativada.`
      );
      router.refresh();
    } finally {
      setTogglingClubId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
              Hub de Casas de Poker
            </h1>
            <Badge variant="success">Admin Geral</Badge>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Controle central de todas as casas: acesse qualquer painel, ative
            módulos por plano e gerencie gestores.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => {
            setEditingClub(null);
            setFormKey((prev) => prev + 1);
            setFormModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova Casa de Poker</span>
        </Button>
      </header>

      {/* KPIs Globais do SaaS */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">Total de Casas</p>
            <p className="money mt-1 text-2xl font-bold text-zinc-100">
              {summary.totalClubs}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">Casas Ativas</p>
            <p className="money mt-1 text-2xl font-bold text-emerald-400">
              {summary.activeCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Jogadores Cadastrados
            </p>
            <p className="money mt-1 text-2xl font-bold text-zinc-100">
              {summary.totalPlayers}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-zinc-400">
              Mesas Abertas (Geral)
            </p>
            <p
              className={`money mt-1 text-2xl font-bold ${
                summary.totalOpenTables > 0
                  ? "text-amber-400"
                  : "text-zinc-300"
              }`}
            >
              {summary.totalOpenTables}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Busca */}
      <div className="relative w-full sm:max-w-md">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar casa por nome, plataforma ou ID..."
          className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 pr-4 pl-10 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      {/* Lista de Casas */}
      {filteredClubs.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Nenhuma casa encontrada"
          description="Cadastre uma nova casa de poker para começar."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredClubs.map((club) => {
            const theme = getClubTheme(club.theme_color);
            const isActiveSelected = club.id === activeClubId;
            const clubManagers = profiles.filter((p) => p.club_id === club.id);
            const activeFeatures = CLUB_FEATURES_META.filter(
              (f) => club.features?.[f.key]
            );

            return (
              <Card
                key={club.id}
                className={`${
                  isActiveSelected ? "border-emerald-500/45" : ""
                } ${club.ativo ? "" : "opacity-75"}`}
              >
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${theme.accentSoftBg} ${theme.accentIcon} ring-1 ${theme.accentSoftRing}`}
                      >
                        <Building2 className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-lg font-bold text-zinc-100">
                            {club.nome}
                          </h2>
                          {isActiveSelected && (
                            <Badge variant="success">Selecionada</Badge>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400">
                          {TIPO_LABELS[club.tipo_operacao] ?? club.tipo_operacao}{" "}
                          • {club.plataforma || "Suprema"}
                          {club.id_suprema ? ` • ID ${club.id_suprema}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant={club.ativo ? "success" : "danger"}>
                        {club.ativo ? "Ativa" : "Inativa"}
                      </Badge>
                      <Badge variant="neutral">
                        {PLANO_LABELS[club.plano] ?? club.plano}
                      </Badge>
                    </div>
                  </div>

                  {/* Métricas rápidas da casa */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
                    <div>
                      <p className="text-zinc-500">Jogadores</p>
                      <p className="money mt-0.5 text-sm font-bold text-zinc-100">
                        {club.playersCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">Mesas Abertas</p>
                      <p
                        className={`money mt-0.5 text-sm font-bold ${
                          club.openTablesCount > 0
                            ? "text-amber-400"
                            : "text-zinc-300"
                        }`}
                      >
                        {club.openTablesCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">Gestores</p>
                      <p className="money mt-0.5 text-sm font-bold text-zinc-100">
                        {clubManagers.length}
                      </p>
                    </div>
                  </div>

                  {/* Visibilidade ativa (Feature Flags) */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Abas e módulos ativos ({activeFeatures.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeFeatures.length === 0 ? (
                        <span className="text-xs text-zinc-500">
                          Nenhuma aba ou módulo ativo
                        </span>
                      ) : (
                        activeFeatures.map((f) => (
                          <span
                            key={f.key}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${theme.badgeClass}`}
                          >
                            <Spade className="h-3 w-3" aria-hidden="true" />
                            <span>{f.label.replace(/^Aba\s+/, "")}</span>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Ações */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={switching && enteringClubId === club.id}
                      onClick={() => handleEnterClub(club.id)}
                    >
                      <span>Entrar no Painel</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingClub(club);
                        setFormKey((prev) => prev + 1);
                        setFormModalOpen(true);
                      }}
                    >
                      <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Módulos & Config</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setManagersClub(club)}
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Gestores</span>
                    </Button>

                    {club.slug !== "clube-do-ph" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={togglingClubId === club.id}
                        onClick={() => handleToggleStatus(club)}
                        className={
                          club.ativo
                            ? "ml-auto text-rose-400 hover:bg-rose-500/10"
                            : "ml-auto text-emerald-400 hover:bg-emerald-500/10"
                        }
                      >
                        {club.ativo ? (
                          <>
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Desativar</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Ativar</span>
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ClubFormModal
        key={formKey}
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        club={editingClub}
        onSuccess={() => router.refresh()}
      />

      <ClubManagersModal
        key={managersClub?.id ?? "closed"}
        isOpen={Boolean(managersClub)}
        onClose={() => setManagersClub(null)}
        club={managersClub}
        managers={
          managersClub
            ? profiles.filter((p) => p.club_id === managersClub.id)
            : []
        }
        invitations={
          managersClub
            ? invitations.filter((i) => i.club_id === managersClub.id)
            : []
        }
        currentUserId={currentUserId}
        onSuccess={() => router.refresh()}
      />
    </div>
  );
}
