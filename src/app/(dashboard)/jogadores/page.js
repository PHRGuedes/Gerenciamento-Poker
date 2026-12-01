import { AlertCircle } from "lucide-react";
import { PlayersClient } from "@/components/players/PlayersClient";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function JogadoresPage({ searchParams }) {
  const { supabase } = await requireManager();
  const resolvedParams = await searchParams;
  const initialStatusFilter = String(resolvedParams?.filtro ?? "todos");

  const [playersResult, settingsResult] = await Promise.all([
    supabase
      .from("players")
      .select(
        "id, nome, nick, id_suprema, telefone, funcao, limite_fiado, saldo_atual, ativo, observacoes, created_at, updated_at"
      )
      .order("ativo", { ascending: false })
      .order("nick", { ascending: true }),
    supabase
      .from("club_settings")
      .select("id, nome_clube, id_suprema, plataforma, chave_pix")
      .eq("id", 1)
      .maybeSingle(),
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

  return (
    <PlayersClient
      initialPlayers={playersResult.data ?? []}
      clubSettings={settingsResult.data ?? null}
      initialStatusFilter={initialStatusFilter}
    />
  );
}
