import { AlertCircle } from "lucide-react";
import { HubClient } from "@/components/hub/HubClient";
import { requireSuperAdmin } from "@/lib/auth/require-manager";
import { normalizeClubFeatures } from "@/lib/clubs/theme";

export const dynamic = "force-dynamic";

export default async function HubPage() {
  const { user, clubId, supabase } = await requireSuperAdmin();

  const [
    clubsResult,
    profilesResult,
    invitationsResult,
    playersResult,
    tablesResult,
  ] = await Promise.all([
    supabase
      .from("clubs")
      .select(
        "id, slug, nome, id_suprema, plataforma, tipo_operacao, chave_pix, theme_color, rake_padrao_percent, cucurucho_padrao, features, plano, ativo, created_at"
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("profiles")
      .select(
        "id, club_id, email, nome, nick, role, is_super_admin, ativo, created_at"
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("club_invitations")
      .select("id, club_id, email, nome, nick, role, created_at")
      .is("accepted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("players").select("id, club_id, ativo"),
    supabase
      .from("poker_tables")
      .select("id, club_id, status")
      .eq("status", "aberta"),
  ]);

  if (clubsResult.error) {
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
            Não foi possível carregar o Hub de Casas.
          </p>
          <p className="mt-1 text-xs text-rose-300/80">
            {clubsResult.error.message}
          </p>
        </div>
      </div>
    );
  }

  const playerCountByClub = new Map();
  (playersResult.data ?? []).forEach((p) => {
    playerCountByClub.set(p.club_id, (playerCountByClub.get(p.club_id) ?? 0) + 1);
  });

  const openTablesByClub = new Map();
  (tablesResult.data ?? []).forEach((t) => {
    openTablesByClub.set(t.club_id, (openTablesByClub.get(t.club_id) ?? 0) + 1);
  });

  const clubs = (clubsResult.data ?? []).map((c) => ({
    ...c,
    features: normalizeClubFeatures(c.features),
    playersCount: playerCountByClub.get(c.id) ?? 0,
    openTablesCount: openTablesByClub.get(c.id) ?? 0,
  }));

  return (
    <HubClient
      clubs={clubs}
      profiles={profilesResult.data ?? []}
      invitations={invitationsResult.data ?? []}
      activeClubId={clubId}
      currentUserId={user.id}
    />
  );
}
