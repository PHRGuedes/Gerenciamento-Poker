import { AlertCircle } from "lucide-react";
import { ClubSettingsClient } from "@/components/settings/ClubSettingsClient";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const { supabase } = await requireManager();

  const { data: settings, error } = await supabase
    .from("club_settings")
    .select(
      "id, nome_clube, id_suprema, plataforma, chave_pix, rake_padrao_percent, cucurucho_padrao, divisao_socios_definida, divisao_socios_json, updated_at"
    )
    .eq("id", 1)
    .maybeSingle();

  if (error) {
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
            Não foi possível carregar as configurações do clube.
          </p>
          <p className="mt-1 text-xs text-rose-300/80">
            Verifique a conexão com o Supabase e tente novamente.
          </p>
        </div>
      </div>
    );
  }

  return <ClubSettingsClient initialSettings={settings} />;
}
