import { AlertCircle } from "lucide-react";
import { TablesClient } from "@/components/tables/TablesClient";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function MesasPage() {
  const { supabase } = await requireManager();

  const [tablesResult, templatesResult, profilesResult, settingsResult] =
    await Promise.all([
      supabase
        .from("poker_tables")
        .select(
          "id, template_id, nome_mesa, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, status, rake_gerado, observacoes_abertura, observacoes_fechamento, opened_by, closed_by, opened_at, closed_at"
        )
        .order("opened_at", { ascending: false })
        .limit(300),
      supabase
        .from("table_templates")
        .select(
          "id, nome_modelo, modalidade, tipo_jogo, blinds_ou_buyin, cucurucho_valor, rake_percent, observacoes, created_at"
        )
        .order("created_at", { ascending: true }),
      supabase.from("profiles").select("id, nome, nick"),
      supabase
        .from("club_settings")
        .select("rake_padrao_percent, cucurucho_padrao")
        .eq("id", 1)
        .maybeSingle(),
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

  const defaults = {
    rake: Number(settingsResult.data?.rake_padrao_percent ?? 5),
    cucurucho: Number(settingsResult.data?.cucurucho_padrao ?? 3),
  };

  return (
    <TablesClient
      openTables={openTables}
      closedTables={closedTables}
      templates={templatesResult.data ?? []}
      defaults={defaults}
      serverNowIso={new Date().toISOString()}
    />
  );
}
