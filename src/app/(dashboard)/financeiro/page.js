import { AlertCircle } from "lucide-react";
import { FinanceClient } from "@/components/finance/FinanceClient";
import { requireClubFeature } from "@/lib/auth/require-manager";
import { toSaoPauloDateIso } from "@/lib/utils/formatters";

export const dynamic = "force-dynamic";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getMondayOfWeekIso(dateIso) {
  const ref = new Date(`${dateIso}T12:00:00Z`);
  const day = ref.getUTCDay(); // 0 (Dom) .. 6 (Sab)
  const diffToMonday = (day + 6) % 7;
  ref.setUTCDate(ref.getUTCDate() - diffToMonday);
  return ref.toISOString().slice(0, 10);
}

function resolveDateRange(rawParams) {
  const todayIso = toSaoPauloDateIso(new Date());
  const rawPeriod = String(rawParams?.periodo ?? "mes");
  const period = ["semana", "mes", "tudo", "custom"].includes(rawPeriod)
    ? rawPeriod
    : "mes";

  if (period === "tudo") {
    return { period, todayIso, dataInicio: null, dataFim: null };
  }

  if (period === "semana") {
    return {
      period,
      todayIso,
      dataInicio: getMondayOfWeekIso(todayIso),
      dataFim: todayIso,
    };
  }

  if (period === "custom") {
    const start = ISO_DATE_REGEX.test(String(rawParams?.data_inicio ?? ""))
      ? String(rawParams.data_inicio)
      : `${todayIso.slice(0, 7)}-01`;
    const end = ISO_DATE_REGEX.test(String(rawParams?.data_fim ?? ""))
      ? String(rawParams.data_fim)
      : todayIso;

    return start <= end
      ? { period, todayIso, dataInicio: start, dataFim: end }
      : { period, todayIso, dataInicio: end, dataFim: start };
  }

  return {
    period: "mes",
    todayIso,
    dataInicio: `${todayIso.slice(0, 7)}-01`,
    dataFim: todayIso,
  };
}

export default async function FinanceiroPage({ searchParams }) {
  const { club, clubId, features, supabase } =
    await requireClubFeature("financeiro");

  const resolvedParams = await searchParams;
  const { period, todayIso, dataInicio, dataFim } =
    resolveDateRange(resolvedParams);

  let tablesQuery = supabase
    .from("poker_tables")
    .select("id, rake_gerado, closed_at")
    .eq("club_id", clubId)
    .eq("status", "encerrada");

  let expensesQuery = supabase
    .from("expenses")
    .select(
      "id, descricao, categoria, valor, data_despesa, paga, observacoes, created_by, created_at"
    )
    .eq("club_id", clubId)
    .order("data_despesa", { ascending: false })
    .order("created_at", { ascending: false });

  let withdrawalsQuery = supabase
    .from("partner_withdrawals")
    .select(
      "id, partner_id, nome_socio, valor, data_retirada, tipo_retirada, observacoes, created_by, created_at"
    )
    .eq("club_id", clubId)
    .order("data_retirada", { ascending: false })
    .order("created_at", { ascending: false });

  if (dataInicio && dataFim) {
    tablesQuery = tablesQuery
      .gte("closed_at", `${dataInicio}T00:00:00-03:00`)
      .lte("closed_at", `${dataFim}T23:59:59.999-03:00`);

    expensesQuery = expensesQuery
      .gte("data_despesa", dataInicio)
      .lte("data_despesa", dataFim);

    withdrawalsQuery = withdrawalsQuery
      .gte("data_retirada", dataInicio)
      .lte("data_retirada", dataFim);
  }

  const [
    tablesResult,
    expensesResult,
    withdrawalsResult,
    profilesResult,
    auditLogsResult,
  ] = await Promise.all([
    tablesQuery,
    expensesQuery,
    withdrawalsQuery,
    supabase
      .from("profiles")
      .select("id, nome, nick, role, ativo")
      .or(`club_id.eq.${clubId},is_super_admin.eq.true`)
      .order("nome", { ascending: true }),
    supabase
      .from("club_audit_logs")
      .select(
        "id, entidade, registro_id, acao, resumo, dados_anteriores, dados_novos, performed_by, performed_at"
      )
      .eq("club_id", clubId)
      .order("performed_at", { ascending: false })
      .limit(100),
  ]);

  if (
    tablesResult.error ||
    expensesResult.error ||
    withdrawalsResult.error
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
            Não foi possível carregar os dados financeiros.
          </p>
          <p className="mt-1 text-xs text-rose-300/80">
            Verifique a conexão com o Supabase e recarregue a página.
          </p>
        </div>
      </div>
    );
  }

  const profiles = profilesResult.data ?? [];
  const activeManagers = profiles.filter((p) => p.ativo);
  const profilesMap = new Map(
    profiles.map((p) => [p.id, p.nick || p.nome])
  );

  const closedTables = tablesResult.data ?? [];
  const rakeBruto = closedTables.reduce(
    (sum, t) => sum + Number(t.rake_gerado ?? 0),
    0
  );

  const expenses = (expensesResult.data ?? []).map((item) => ({
    ...item,
    createdByName: item.created_by
      ? (profilesMap.get(item.created_by) ?? null)
      : null,
  }));

  const withdrawals = (withdrawalsResult.data ?? []).map((item) => ({
    ...item,
    createdByName: item.created_by
      ? (profilesMap.get(item.created_by) ?? null)
      : null,
  }));

  const clubAuditLogs = (auditLogsResult.data ?? []).map((log) => ({
    ...log,
    performedByName: log.performed_by
      ? (profilesMap.get(log.performed_by) ?? null)
      : null,
  }));

  return (
    <FinanceClient
      key={`${period}-${dataInicio ?? "all"}-${dataFim ?? "all"}`}
      period={period}
      dataInicio={dataInicio}
      dataFim={dataFim}
      todayIso={todayIso}
      rakeBruto={Math.round(rakeBruto * 100) / 100}
      closedTablesCount={closedTables.length}
      expenses={expenses}
      withdrawals={withdrawals}
      managers={activeManagers}
      clubAuditLogs={clubAuditLogs}
      features={features}
      clubSettings={
        club
          ? {
              id: club.id,
              nome: club.nome,
              divisao_socios_definida: club.divisao_socios_definida,
              divisao_socios_json: club.divisao_socios_json,
            }
          : null
      }
    />
  );
}
