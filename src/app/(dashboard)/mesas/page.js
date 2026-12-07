import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { TablesClient } from "@/components/tables/TablesClient";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

function getTodaySaoPauloIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function MesasPage() {
  const { club, clubId, features, supabase } = await requireManager();

  if (features?.mesas === false) {
    redirect("/dashboard");
  }

  const [
    tablesResult,
    templatesResult,
    profilesResult,
    rakeWithdrawalsResult,
  ] = await Promise.all([
    supabase
      .from("poker_tables")
      .select(
        "id, template_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, status, rake_gerado, observacoes_abertura, observacoes_fechamento, opened_by, closed_by, opened_at, closed_at"
      )
      .eq("club_id", clubId)
      .order("opened_at", { ascending: false })
      .limit(300),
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

  if (tablesResult.error || templatesResult.error) {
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

  const enrichedTables = (tablesResult.data ?? []).map((table) => ({
    ...table,
    openedByName: table.opened_by
      ? (profilesMap.get(table.opened_by) ?? null)
      : null,
    closedByName: table.closed_by
      ? (profilesMap.get(table.closed_by) ?? null)
      : null,
  }));

  const openTables = enrichedTables.filter((t) => t.status === "aberta");
  const closedTables = enrichedTables
    .filter((t) => t.status === "encerrada")
    .sort(
      (a, b) =>
        new Date(b.closed_at || b.opened_at) -
        new Date(a.closed_at || a.opened_at)
    );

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
      templates={templatesResult.data ?? []}
      rakeWithdrawals={rakeWithdrawals}
      managers={activeManagers}
      todayIso={getTodaySaoPauloIso()}
      defaults={defaults}
      serverNowIso={new Date().toISOString()}
    />
  );
}
