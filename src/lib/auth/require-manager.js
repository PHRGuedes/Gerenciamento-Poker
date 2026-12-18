import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDefaultClubRoute, normalizeClubFeatures } from "@/lib/clubs/theme";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_CLUB_COOKIE = "clube_ph_active_club_id";

const ALLOWED_ROLES = new Set(["gestor", "socio_gestor"]);

const CLUB_SELECT =
  "id, slug, nome, id_suprema, plataforma, tipo_operacao, chave_pix, theme_color, logo_url, rake_padrao_percent, cucurucho_padrao, divisao_socios_definida, divisao_socios_json, features, plano, ativo, created_at, updated_at";

export const requireManager = cache(async function requireManager() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, club_id, email, nome, nick, role, is_super_admin, ativo, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.ativo !== true ||
    !ALLOWED_ROLES.has(profile.role)
  ) {
    redirect("/acesso-negado");
  }

  const isSuperAdmin = Boolean(profile.is_super_admin);
  let targetClubId = profile.club_id ?? null;

  if (isSuperAdmin) {
    const cookieStore = await cookies();
    const cookieClubId = cookieStore.get(ACTIVE_CLUB_COOKIE)?.value?.trim();
    if (cookieClubId) {
      targetClubId = cookieClubId;
    }
  }

  let club = null;

  if (targetClubId) {
    const { data: clubData } = await supabase
      .from("clubs")
      .select(CLUB_SELECT)
      .eq("id", targetClubId)
      .maybeSingle();
    club = clubData ?? null;
  }

  if (!club && isSuperAdmin) {
    const { data: fallbackClub } = await supabase
      .from("clubs")
      .select(CLUB_SELECT)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    club = fallbackClub ?? null;
  }

  if (!club || (!isSuperAdmin && club.ativo !== true)) {
    redirect("/acesso-negado");
  }

  const normalizedClub = {
    ...club,
    features: normalizeClubFeatures(club.features),
  };

  return {
    user,
    profile,
    isSuperAdmin,
    club: normalizedClub,
    clubId: normalizedClub.id,
    features: normalizedClub.features,
    supabase,
  };
});

export async function requireClubFeature(featureKey) {
  const context = await requireManager();
  if (featureKey && context.features?.[featureKey] === false) {
    redirect(getDefaultClubRoute(context.features));
  }
  return context;
}

export async function requireSuperAdmin() {
  const context = await requireManager();
  if (!context.isSuperAdmin) {
    redirect("/dashboard");
  }
  return context;
}
