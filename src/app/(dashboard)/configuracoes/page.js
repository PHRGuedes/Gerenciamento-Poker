import { AlertCircle } from "lucide-react";
import { ClubSettingsClient } from "@/components/settings/ClubSettingsClient";
import { ClubTeamSection } from "@/components/settings/ClubTeamSection";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const { user, club, clubId, supabase } = await requireManager();

  if (!club) {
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

  const [managersResult, invitationsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, club_id, nome, nick, email, role, is_super_admin, ativo")
      .eq("club_id", clubId)
      .order("is_super_admin", { ascending: false })
      .order("ativo", { ascending: false })
      .order("nome", { ascending: true }),
    supabase
      .from("club_invitations")
      .select("id, club_id, email, nome, nick, role, created_at, accepted_at")
      .eq("club_id", clubId)
      .is("accepted_at", null)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="space-y-8">
      <ClubSettingsClient
        initialSettings={{
          ...club,
          nome_clube: club.nome,
        }}
      />

      <ClubTeamSection
        clubName={club.nome}
        managers={managersResult.data ?? []}
        invitations={invitationsResult.data ?? []}
        currentUserId={user.id}
      />
    </div>
  );
}
