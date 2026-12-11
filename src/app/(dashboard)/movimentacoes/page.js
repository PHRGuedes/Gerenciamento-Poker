import { AlertCircle } from "lucide-react";
import { TransactionsClient } from "@/components/transactions/TransactionsClient";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

const TX_SELECT =
  "id, player_id, tipo, valor, valor_abatido_fiado, valor_saque_pix, status_saque, status_pagamento, valor_pago_inicial, valor_pago_ou_abatido, valor_recebido_pix, marcado_pago_direto, gerar_saque_pix, abater_fiado, metodo_quitacao_card, observacoes, created_by, paid_by, paid_at, pagamento_confirmado_at, pagamento_confirmado_by, created_at";

export default async function MovimentacoesPage() {
  const { clubId, features, supabase } = await requireManager();

  const [
    playersResult,
    recentTxResult,
    pendingCardsResult,
    pendingWithdrawalsResult,
    profilesResult,
    summaryResult,
    auditLogsResult,
  ] = await Promise.all([
    supabase
      .from("players")
      .select(
        "id, nome, nick, id_suprema, telefone, funcao, limite_fiado, saldo_atual, ativo"
      )
      .eq("club_id", clubId)
      .order("nick", { ascending: true }),
    supabase
      .from("transactions")
      .select(TX_SELECT)
      .eq("club_id", clubId)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("transactions")
      .select(TX_SELECT)
      .eq("club_id", clubId)
      .eq("tipo", "buyin_fiado")
      .eq("status_pagamento", "pendente")
      .order("created_at", { ascending: false }),
    supabase
      .from("transactions")
      .select(TX_SELECT)
      .eq("club_id", clubId)
      .eq("status_saque", "pendente")
      .order("created_at", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, nome, nick")
      .or(`club_id.eq.${clubId},is_super_admin.eq.true`),
    supabase.rpc("get_caixa_summary", { p_club_id: clubId }),
    supabase
      .from("transaction_audit_logs")
      .select(
        "id, transaction_id, player_id, player_nick, player_nome, acao, dados_anteriores, dados_novos, performed_by, performed_at"
      )
      .eq("club_id", clubId)
      .order("performed_at", { ascending: false })
      .limit(100),
  ]);

  if (
    playersResult.error ||
    recentTxResult.error ||
    pendingCardsResult.error ||
    pendingWithdrawalsResult.error ||
    summaryResult.error
  ) {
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
            Verifique a conexão com o Supabase e recarregue a página.
          </p>
        </div>
      </div>
    );
  }

  const allPlayers = playersResult.data ?? [];
  const activePlayers = allPlayers.filter((p) => p.ativo);
  const profiles = profilesResult.data ?? [];

  const playersMap = new Map(allPlayers.map((p) => [p.id, p]));
  const profilesMap = new Map(
    profiles.map((prof) => [prof.id, prof.nick || prof.nome])
  );

  function enrichTransaction(tx) {
    return {
      ...tx,
      player: playersMap.get(tx.player_id) ?? null,
      createdByName: tx.created_by
        ? (profilesMap.get(tx.created_by) ?? null)
        : null,
      paidByName: tx.paid_by ? (profilesMap.get(tx.paid_by) ?? null) : null,
      confirmedByName: tx.pagamento_confirmado_by
        ? (profilesMap.get(tx.pagamento_confirmado_by) ?? null)
        : null,
    };
  }

  const enrichedTransactions = (recentTxResult.data ?? []).map(enrichTransaction);

  // Garante todos os cards pendentes (mesmo acima de 300 lançamentos) + os recentes pagos/descontados
  const sentChipMap = new Map();
  (pendingCardsResult.data ?? []).forEach((tx) => {
    sentChipMap.set(tx.id, enrichTransaction(tx));
  });
  enrichedTransactions.forEach((tx) => {
    if (
      (tx.tipo === "buyin_pix" || tx.tipo === "buyin_fiado") &&
      !sentChipMap.has(tx.id)
    ) {
      sentChipMap.set(tx.id, tx);
    }
  });

  const sentChipEntries = Array.from(sentChipMap.values()).sort((a, b) => {
    const aPending = a.status_pagamento === "pendente" ? 0 : 1;
    const bPending = b.status_pagamento === "pendente" ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const pendingWithdrawals = (pendingWithdrawalsResult.data ?? []).map(
    enrichTransaction
  );

  const auditLogs = (auditLogsResult.data ?? []).map((log) => ({
    ...log,
    performedByName: log.performed_by
      ? (profilesMap.get(log.performed_by) ?? null)
      : null,
  }));

  return (
    <TransactionsClient
      activePlayers={activePlayers}
      allPlayers={allPlayers}
      sentChipEntries={sentChipEntries}
      pendingWithdrawals={pendingWithdrawals}
      allTransactions={enrichedTransactions}
      caixaSummary={summaryResult.data ?? null}
      auditLogs={auditLogs}
      features={features}
    />
  );
}
