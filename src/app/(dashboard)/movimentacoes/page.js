import { AlertCircle } from "lucide-react";
import { TransactionsClient } from "@/components/transactions/TransactionsClient";
import { requireClubFeature } from "@/lib/auth/require-manager";
import {
  buildSaoPauloDateFilterBounds,
  saoPauloDateBoundsToTimestampRange,
  toSaoPauloDateIso,
} from "@/lib/utils/formatters";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

const TX_SELECT =
  "id, player_id, tipo, valor, valor_abatido_fiado, valor_saque_pix, status_saque, status_pagamento, valor_pago_inicial, valor_pago_ou_abatido, valor_recebido_pix, marcado_pago_direto, gerar_saque_pix, abater_fiado, metodo_quitacao_card, observacoes, created_by, paid_by, paid_at, pagamento_confirmado_at, pagamento_confirmado_by, created_at";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const ALLOWED_TYPES = new Set([
  "buyin_pix",
  "buyin_fiado",
  "pagamento_fiado",
  "cashout",
  "ajuste",
]);
const ALLOWED_PAYMENT_STATUS = new Set([
  "pendente",
  "pago",
  "descontado_no_saque",
  "nao_aplicavel",
]);
const ALLOWED_WITHDRAWAL_STATUS = new Set([
  "pendente",
  "pago",
  "nao_aplicavel",
]);
const ALLOWED_DATE_FILTERS = new Set([
  "todas",
  "hoje",
  "ontem",
  "7dias",
  "mes",
  "custom",
]);

function parseLedgerParams(rawParams) {
  const rawJogador = String(rawParams?.jogador ?? "todos").trim();
  const jogador = UUID_REGEX.test(rawJogador) ? rawJogador : "todos";

  const rawTipo = String(rawParams?.tipo ?? "todos").trim();
  const tipo = ALLOWED_TYPES.has(rawTipo) ? rawTipo : "todos";

  const rawPagamento = String(rawParams?.pagamento ?? "todos").trim();
  const pagamento = ALLOWED_PAYMENT_STATUS.has(rawPagamento)
    ? rawPagamento
    : "todos";

  const rawSaque = String(rawParams?.saque ?? "todos").trim();
  const saque = ALLOWED_WITHDRAWAL_STATUS.has(rawSaque) ? rawSaque : "todos";

  const rawPeriodo = String(rawParams?.periodo ?? "todas").trim();
  const periodo = ALLOWED_DATE_FILTERS.has(rawPeriodo) ? rawPeriodo : "todas";

  const todayIso = toSaoPauloDateIso(new Date());
  let dataInicio = "";
  let dataFim = "";

  if (periodo === "custom") {
    const rawStart = String(rawParams?.data_inicio ?? "").trim();
    const rawEnd = String(rawParams?.data_fim ?? "").trim();
    dataInicio = ISO_DATE_REGEX.test(rawStart) ? rawStart : todayIso;
    dataFim = ISO_DATE_REGEX.test(rawEnd) ? rawEnd : todayIso;
    if (dataInicio && dataFim && dataInicio > dataFim) {
      [dataInicio, dataFim] = [dataFim, dataInicio];
    }
  }

  const parsedPage = Number.parseInt(String(rawParams?.pagina ?? "1"), 10);
  const pagina = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  return {
    jogador,
    tipo,
    pagamento,
    saque,
    periodo,
    data_inicio: dataInicio,
    data_fim: dataFim,
    pagina,
  };
}

function buildFilteredLedgerQuery(supabase, clubId, filters) {
  let query = supabase
    .from("transactions")
    .select(TX_SELECT, { count: "exact" })
    .eq("club_id", clubId);

  if (filters.jogador !== "todos") {
    query = query.eq("player_id", filters.jogador);
  }
  if (filters.tipo !== "todos") {
    query = query.eq("tipo", filters.tipo);
  }
  if (filters.pagamento !== "todos") {
    query = query.eq("status_pagamento", filters.pagamento);
  }
  if (filters.saque !== "todos") {
    query = query.eq("status_saque", filters.saque);
  }

  const dateBounds = buildSaoPauloDateFilterBounds(
    filters.periodo,
    filters.data_inicio,
    filters.data_fim
  );
  const { startIso, endIso } = saoPauloDateBoundsToTimestampRange(dateBounds);

  if (startIso) {
    query = query.gte("created_at", startIso);
  }
  if (endIso) {
    query = query.lte("created_at", endIso);
  }

  return query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
}

export default async function MovimentacoesPage({ searchParams }) {
  const { clubId, features, supabase } =
    await requireClubFeature("movimentacoes");
  const resolvedParams = await searchParams;
  const filters = parseLedgerParams(resolvedParams);

  const from = (filters.pagina - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const [
    playersResult,
    ledgerResult,
    pendingCardsResult,
    settledCardsResult,
    pendingWithdrawalsResult,
    profilesResult,
    summaryResult,
    auditLogsResult,
  ] = await Promise.all([
    supabase
      .from("players")
      .select(
        "id, nome, nick, id_suprema, telefone, funcao, saldo_atual, ativo"
      )
      .eq("club_id", clubId)
      .order("nick", { ascending: true }),
    buildFilteredLedgerQuery(supabase, clubId, filters).range(from, to),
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
      .in("tipo", ["buyin_pix", "buyin_fiado"])
      .neq("status_pagamento", "pendente")
      .order("created_at", { ascending: false })
      .limit(200),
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

  let finalLedgerResult = ledgerResult;
  const totalCount = Number(ledgerResult.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  let currentPage = filters.pagina;

  if (!ledgerResult.error && totalCount > 0 && currentPage > totalPages) {
    currentPage = totalPages;
    const clampedFrom = (currentPage - 1) * PAGE_SIZE;
    const clampedTo = clampedFrom + PAGE_SIZE - 1;
    finalLedgerResult = await buildFilteredLedgerQuery(
      supabase,
      clubId,
      filters
    ).range(clampedFrom, clampedTo);
  }

  if (
    playersResult.error ||
    finalLedgerResult.error ||
    pendingCardsResult.error ||
    settledCardsResult.error ||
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

  const ledgerTransactions = (finalLedgerResult.data ?? []).map(
    enrichTransaction
  );

  // Garante todos os cards pendentes + cards recentes já quitados/descontados independentemente da paginação
  const sentChipMap = new Map();
  (pendingCardsResult.data ?? []).forEach((tx) => {
    sentChipMap.set(tx.id, enrichTransaction(tx));
  });
  (settledCardsResult.data ?? []).forEach((tx) => {
    if (!sentChipMap.has(tx.id)) {
      sentChipMap.set(tx.id, enrichTransaction(tx));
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
      allTransactions={ledgerTransactions}
      ledgerPagination={{
        currentPage,
        totalPages,
        totalCount,
        pageSize: PAGE_SIZE,
      }}
      ledgerFilters={{
        jogador: filters.jogador,
        tipo: filters.tipo,
        pagamento: filters.pagamento,
        saque: filters.saque,
        periodo: filters.periodo,
        data_inicio: filters.data_inicio,
        data_fim: filters.data_fim,
      }}
      caixaSummary={summaryResult.data ?? null}
      auditLogs={auditLogs}
      features={features}
    />
  );
}
