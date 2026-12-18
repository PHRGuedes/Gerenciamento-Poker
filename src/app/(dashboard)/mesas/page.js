import { AlertCircle } from "lucide-react";
import { TablesClient } from "@/components/tables/TablesClient";
import { requireClubFeature } from "@/lib/auth/require-manager";
import {
  buildSaoPauloDateFilterBounds,
  saoPauloDateBoundsToTimestampRange,
  toSaoPauloDateIso,
} from "@/lib/utils/formatters";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

const TABLE_SELECT =
  "id, template_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, status, rake_gerado, observacoes_abertura, observacoes_fechamento, opened_by, closed_by, opened_at, closed_at";

const ALLOWED_PERIODS = new Set(["todos", "hoje", "7d", "30d", "mes_atual"]);

function parseTableHistoryParams(rawParams) {
  const rawModalidade = String(rawParams?.modalidade ?? "todas").trim();
  const modalidade = rawModalidade || "todas";

  const rawPeriodo = String(rawParams?.periodo ?? "todos").trim();
  const periodo = ALLOWED_PERIODS.has(rawPeriodo) ? rawPeriodo : "todos";

  const parsedPage = Number.parseInt(String(rawParams?.pagina ?? "1"), 10);
  const pagina = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  return { modalidade, periodo, pagina };
}

function buildClosedTablesQuery(supabase, clubId, modalidade, startIso, endIso) {
  let query = supabase
    .from("poker_tables")
    .select(TABLE_SELECT, { count: "exact" })
    .eq("club_id", clubId)
    .eq("status", "encerrada");

  if (modalidade !== "todas") {
    query = query.eq("modalidade", modalidade);
  }
  if (startIso) {
    query = query.gte("closed_at", startIso);
  }
  if (endIso) {
    query = query.lte("closed_at", endIso);
  }

  return query
    .order("closed_at", { ascending: false, nullsFirst: false })
    .order("opened_at", { ascending: false });
}

export default async function MesasPage({ searchParams }) {
  const { club, clubId, features, supabase } =
    await requireClubFeature("mesas");

  const resolvedParams = await searchParams;
  const filters = parseTableHistoryParams(resolvedParams);
  const dateBounds =
    filters.periodo === "todos"
      ? null
      : buildSaoPauloDateFilterBounds(filters.periodo);
  const { startIso, endIso } = saoPauloDateBoundsToTimestampRange(dateBounds);

  const from = (filters.pagina - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const [
    openTablesResult,
    closedTablesResult,
    tablesSummaryResult,
    templatesResult,
    profilesResult,
    rakeWithdrawalsResult,
  ] = await Promise.all([
    supabase
      .from("poker_tables")
      .select(TABLE_SELECT)
      .eq("club_id", clubId)
      .eq("status", "aberta")
      .order("opened_at", { ascending: false }),
    buildClosedTablesQuery(
      supabase,
      clubId,
      filters.modalidade,
      startIso,
      endIso
    ).range(from, to),
    supabase.rpc("get_tables_summary", {
      p_club_id: clubId,
      p_modalidade: filters.modalidade === "todas" ? null : filters.modalidade,
      p_start_at: startIso,
      p_end_at: endIso,
    }),
    supabase
      .from("table_templates")
      .select(
        "id, nome_modelo, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, observacoes, created_at"
      )
      .eq("club_id", clubId)
      .order("created_at", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, nome, nick, role, ativo")
      .or(`club_id.eq.${clubId},is_super_admin.eq.true`)
      .order("nome", { ascending: true }),
    supabase
      .from("partner_withdrawals")
      .select(
        "id, partner_id, nome_socio, valor, data_retirada, tipo_retirada, observacoes, created_by, created_at"
      )
      .eq("club_id", clubId)
      .eq("tipo_retirada", "rake")
      .order("data_retirada", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  let finalClosedResult = closedTablesResult;
  const filteredTotalCount = Number(closedTablesResult.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(filteredTotalCount / PAGE_SIZE));
  let currentPage = filters.pagina;

  if (
    !closedTablesResult.error &&
    filteredTotalCount > 0 &&
    currentPage > totalPages
  ) {
    currentPage = totalPages;
    const clampedFrom = (currentPage - 1) * PAGE_SIZE;
    const clampedTo = clampedFrom + PAGE_SIZE - 1;
    finalClosedResult = await buildClosedTablesQuery(
      supabase,
      clubId,
      filters.modalidade,
      startIso,
      endIso
    ).range(clampedFrom, clampedTo);
  }

  if (
    openTablesResult.error ||
    finalClosedResult.error ||
    tablesSummaryResult.error ||
    templatesResult.error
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
            Não foi possível carregar as mesas e modelos.
          </p>
          <p className="mt-1 text-xs text-rose-300/80">
            Verifique a conexão com o Supabase e tente novamente.
          </p>
        </div>
      </div>
    );
  }

  const profilesMap = new Map(
    (profilesResult.data ?? []).map((p) => [p.id, p.nick || p.nome])
  );

  function enrichTable(table) {
    return {
      ...table,
      openedByName: table.opened_by
        ? (profilesMap.get(table.opened_by) ?? null)
        : null,
      closedByName: table.closed_by
        ? (profilesMap.get(table.closed_by) ?? null)
        : null,
    };
  }

  const openTables = (openTablesResult.data ?? []).map(enrichTable);
  const closedTables = (finalClosedResult.data ?? []).map(enrichTable);

  const summary = tablesSummaryResult.data ?? {};
  const closedSummary = {
    totalClosedCount: Number(summary.total_closed_count ?? 0),
    totalHistoricRake: Number(summary.total_historic_rake ?? 0),
    filteredClosedCount: Number(
      summary.filtered_closed_count ?? filteredTotalCount
    ),
    filteredRakeTotal: Number(summary.filtered_rake_total ?? 0),
    modalities: Array.isArray(summary.modalities) ? summary.modalities : [],
  };

  const activeManagers = (profilesResult.data ?? []).filter((p) => p.ativo);

  const rakeWithdrawals = (rakeWithdrawalsResult.data ?? []).map((item) => ({
    ...item,
    createdByName: item.created_by
      ? (profilesMap.get(item.created_by) ?? null)
      : null,
  }));

  const defaults = {
    rake: Number(club?.rake_padrao_percent ?? 5),
    cucurucho: Number(club?.cucurucho_padrao ?? 3),
  };

  return (
    <TablesClient
      openTables={openTables}
      closedTables={closedTables}
      closedSummary={closedSummary}
      closedPagination={{
        currentPage,
        totalPages,
        totalCount: filteredTotalCount,
        pageSize: PAGE_SIZE,
      }}
      closedFilters={{
        modalidade: filters.modalidade,
        periodo: filters.periodo,
      }}
      templates={templatesResult.data ?? []}
      rakeWithdrawals={rakeWithdrawals}
      managers={activeManagers}
      features={features}
      todayIso={toSaoPauloDateIso(new Date())}
      defaults={defaults}
      serverNowIso={new Date().toISOString()}
    />
  );
}
