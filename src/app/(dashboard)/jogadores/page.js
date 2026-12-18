import { AlertCircle } from "lucide-react";
import { PlayersClient } from "@/components/players/PlayersClient";
import { requireClubFeature } from "@/lib/auth/require-manager";
import { computeDebtAgeDays, toSaoPauloDateIso } from "@/lib/utils/formatters";

export const dynamic = "force-dynamic";

export default async function JogadoresPage({ searchParams }) {
  const { club, clubId, features, supabase } =
    await requireClubFeature("jogadores");
  const resolvedParams = await searchParams;
  const initialStatusFilter = String(resolvedParams?.filtro ?? "todos");

  const [playersResult, unpaidResult] = await Promise.all([
    supabase
      .from("players")
      .select(
        "id, nome, nick, id_suprema, telefone, funcao, saldo_atual, ativo, observacoes, created_at, updated_at"
      )
      .eq("club_id", clubId)
      .order("ativo", { ascending: false })
      .order("nick", { ascending: true }),
    supabase
      .from("transactions")
      .select("player_id, created_at")
      .eq("club_id", clubId)
      .eq("tipo", "buyin_fiado")
      .eq("status_pagamento", "pendente")
      .order("created_at", { ascending: true }),
  ]);

  if (playersResult.error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300"
      >
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-rose-400"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold text-rose-200">
            Não foi possível carregar a lista de jogadores.
          </p>
          <p className="mt-1 text-xs text-rose-300/80">
            Verifique a conexão com o Supabase e recarregue a página.
          </p>
        </div>
      </div>
    );
  }

  const todayIso = toSaoPauloDateIso(new Date());
  const oldestByPlayer = new Map();
  (unpaidResult.data ?? []).forEach((tx) => {
    if (!oldestByPlayer.has(tx.player_id)) {
      oldestByPlayer.set(tx.player_id, tx.created_at);
    }
  });

  const debtAgeByPlayer = {};
  (playersResult.data ?? []).forEach((p) => {
    if (Number(p.saldo_atual ?? 0) < 0 && oldestByPlayer.has(p.id)) {
      debtAgeByPlayer[p.id] = computeDebtAgeDays(
        oldestByPlayer.get(p.id),
        todayIso
      );
    }
  });

  return (
    <PlayersClient
      initialPlayers={playersResult.data ?? []}
      debtAgeByPlayer={debtAgeByPlayer}
      features={features}
      clubSettings={club ? { ...club, nome_clube: club.nome } : null}
      initialStatusFilter={initialStatusFilter}
    />
  );
}
