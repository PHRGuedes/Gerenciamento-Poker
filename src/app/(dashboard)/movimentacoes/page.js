import { AlertCircle } from "lucide-react";
import { TransactionsClient } from "@/components/transactions/TransactionsClient";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function MovimentacoesPage() {
  const { supabase } = await requireManager();

  const [playersResult, transactionsResult, profilesResult] = await Promise.all(
    [
      supabase
        .from("players")
        .select(
          "id, nome, nick, id_suprema, telefone, funcao, limite_fiado, saldo_atual, ativo"
        )
        .order("nick", { ascending: true }),
      supabase
        .from("transactions")
        .select(
          "id, player_id, tipo, valor, valor_abatido_fiado, valor_saque_pix, status_saque, status_pagamento, valor_pago_inicial, valor_pago_ou_abatido, valor_recebido_pix, marcado_pago_direto, gerar_saque_pix, metodo_quitacao_card, observacoes, created_by, paid_by, paid_at, pagamento_confirmado_at, pagamento_confirmado_by, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(300),
      supabase.from("profiles").select("id, nome, nick"),
    ]
  );

  if (playersResult.error || transactionsResult.error) {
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
            Não foi possível carregar os dados de Caixa e Fichas.
          </p>
          <p className="mt-1 text-xs text-rose-300/80">
            Verifique se a migration 006 foi aplicada no Supabase e recarregue a
            página.
          </p>
        </div>
      </div>
    );
  }

  const allPlayers = playersResult.data ?? [];
  const activePlayers = allPlayers.filter((p) => p.ativo);
  const rawTransactions = transactionsResult.data ?? [];
  const profiles = profilesResult.data ?? [];

  const playersMap = new Map(allPlayers.map((p) => [p.id, p]));
  const profilesMap = new Map(
    profiles.map((prof) => [prof.id, prof.nick || prof.nome])
  );

  const enrichedTransactions = rawTransactions.map((tx) => ({
    ...tx,
    player: playersMap.get(tx.player_id) ?? null,
    createdByName: tx.created_by
      ? (profilesMap.get(tx.created_by) ?? null)
      : null,
    paidByName: tx.paid_by ? (profilesMap.get(tx.paid_by) ?? null) : null,
    confirmedByName: tx.pagamento_confirmado_by
      ? (profilesMap.get(tx.pagamento_confirmado_by) ?? null)
      : null,
  }));

  // Cards de Fichas Enviadas: pendentes primeiro, depois mais recentes
  const sentChipEntries = enrichedTransactions
    .filter((tx) => tx.tipo === "buyin_pix" || tx.tipo === "buyin_fiado")
    .sort((a, b) => {
      const aPending = a.status_pagamento === "pendente" ? 0 : 1;
      const bPending = b.status_pagamento === "pendente" ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return new Date(b.created_at) - new Date(a.created_at);
    });

  // Fila de saques pendentes: mais antigos primeiro (prioridade de pagamento)
  const pendingWithdrawals = enrichedTransactions
    .filter((tx) => tx.status_saque === "pendente")
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  return (
    <TransactionsClient
      activePlayers={activePlayers}
      allPlayers={allPlayers}
      sentChipEntries={sentChipEntries}
      pendingWithdrawals={pendingWithdrawals}
      allTransactions={enrichedTransactions}
    />
  );
}
