"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ACTIVE_CLUB_COOKIE, requireSuperAdmin } from "@/lib/auth/require-manager";
import {
  CLUB_THEMES,
  getDefaultClubRoute,
  normalizeClubFeatures,
} from "@/lib/clubs/theme";
import { parseLocaleNumber } from "@/lib/utils/numbers";

const ALLOWED_TYPES = new Set(["online", "fisica", "hibrida"]);
const ALLOWED_PLANS = new Set(["basico", "completo", "personalizado"]);

function slugify(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export async function selectActiveClubAction(clubId, redirectTo = "/dashboard") {
  const { supabase } = await requireSuperAdmin();

  if (!clubId) {
    return { ok: false, error: "Casa inválida." };
  }

  const { data: club, error } = await supabase
    .from("clubs")
    .select("id, features")
    .eq("id", clubId)
    .maybeSingle();

  if (error || !club) {
    return { ok: false, error: "Casa de poker não encontrada." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_CLUB_COOKIE, club.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/", "layout");

  if (redirectTo) {
    const targetRoute =
      redirectTo === "/dashboard"
        ? getDefaultClubRoute(club.features)
        : redirectTo;
    redirect(targetRoute);
  }

  return { ok: true };
}

export async function createClubAction(data) {
  const { supabase } = await requireSuperAdmin();

  const nome = String(data?.nome ?? "").trim();
  const idSuprema = String(data?.id_suprema ?? "").trim();
  const plataforma = String(data?.plataforma ?? "").trim();
  const tipoOperacao = ALLOWED_TYPES.has(data?.tipo_operacao)
    ? data.tipo_operacao
    : "online";
  const chavePix = String(data?.chave_pix ?? "").trim();
  const themeColor = CLUB_THEMES[data?.theme_color]
    ? data.theme_color
    : "emerald";
  const plano = ALLOWED_PLANS.has(data?.plano) ? data.plano : "completo";
  const rakePadrao = Math.max(
    0,
    Math.min(
      100,
      parseLocaleNumber(data?.rake_padrao_percent, {
        fallback: 5,
        fallbackOnNaN: true,
      })
    )
  );
  const cucuruchoPadrao = Math.max(
    0,
    parseLocaleNumber(data?.cucurucho_padrao, {
      fallback: 3,
      fallbackOnNaN: true,
    })
  );
  const features = normalizeClubFeatures(data?.features);

  if (!nome) {
    return { ok: false, error: "Informe o nome da casa de poker." };
  }

  const baseSlug = slugify(data?.slug || nome) || `casa-${Date.now()}`;
  const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data: existingWithSlug } = await supabase
    .from("clubs")
    .select("id")
    .eq("slug", baseSlug)
    .maybeSingle();

  const finalSlug = existingWithSlug ? uniqueSlug : baseSlug;

  const { data: created, error } = await supabase
    .from("clubs")
    .insert({
      slug: finalSlug,
      nome,
      id_suprema: idSuprema,
      plataforma,
      tipo_operacao: tipoOperacao,
      chave_pix: chavePix,
      theme_color: themeColor,
      rake_padrao_percent: Math.round(rakePadrao * 100) / 100,
      cucurucho_padrao: Math.round(cucuruchoPadrao * 100) / 100,
      features,
      plano,
      ativo: true,
    })
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: error.message || "Não foi possível criar a casa de poker.",
    };
  }

  revalidatePath("/hub");
  revalidatePath("/", "layout");

  return { ok: true, data: created };
}

export async function updateClubByAdminAction(clubId, data) {
  const { supabase } = await requireSuperAdmin();

  if (!clubId) {
    return { ok: false, error: "Casa inválida." };
  }

  const nome = String(data?.nome ?? "").trim();
  if (!nome) {
    return { ok: false, error: "Informe o nome da casa de poker." };
  }

  const payload = {
    nome,
    id_suprema: String(data?.id_suprema ?? "").trim(),
    plataforma: String(data?.plataforma ?? "").trim(),
    tipo_operacao: ALLOWED_TYPES.has(data?.tipo_operacao)
      ? data.tipo_operacao
      : "online",
    chave_pix: String(data?.chave_pix ?? "").trim(),
    theme_color: CLUB_THEMES[data?.theme_color] ? data.theme_color : "emerald",
    plano: ALLOWED_PLANS.has(data?.plano) ? data.plano : "completo",
    rake_padrao_percent: Math.max(
      0,
      Math.min(
        100,
        Math.round(
          parseLocaleNumber(data?.rake_padrao_percent, {
            fallback: 5,
            fallbackOnNaN: true,
          }) * 100
        ) / 100
      )
    ),
    cucurucho_padrao: Math.max(
      0,
      Math.round(
        parseLocaleNumber(data?.cucurucho_padrao, {
          fallback: 3,
          fallbackOnNaN: true,
        }) * 100
      ) / 100
    ),
    features: normalizeClubFeatures(data?.features),
    ativo: data?.ativo !== false,
  };

  const { data: updated, error } = await supabase
    .from("clubs")
    .update(payload)
    .eq("id", clubId)
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: error.message || "Não foi possível atualizar a casa.",
    };
  }

  revalidatePath("/hub");
  revalidatePath("/", "layout");

  return { ok: true, data: updated };
}

export async function toggleClubStatusAction(clubId, ativo) {
  const { supabase } = await requireSuperAdmin();

  const { data: updated, error } = await supabase
    .from("clubs")
    .update({ ativo: Boolean(ativo) })
    .eq("id", clubId)
    .select("*")
    .single();

  if (error) {
    return { ok: false, error: "Não foi possível alterar o status da casa." };
  }

  revalidatePath("/hub");
  revalidatePath("/", "layout");

  return { ok: true, data: updated };
}

export async function inviteOrLinkManagerAction(clubId, data) {
  const { supabase } = await requireSuperAdmin();

  const email = String(data?.email ?? "").trim().toLowerCase();
  const nome = String(data?.nome ?? "").trim();
  const nick = String(data?.nick ?? "").trim();
  const role = data?.role === "socio_gestor" ? "socio_gestor" : "gestor";

  if (!clubId || !email) {
    return {
      ok: false,
      error: "Informe o e-mail do gestor.",
    };
  }

  const { data: rpcResult, error } = await supabase.rpc(
    "invite_or_link_club_manager",
    {
      p_club_id: clubId,
      p_email: email,
      p_nome: nome || null,
      p_nick: nick || null,
      p_role: role,
    }
  );

  if (error) {
    return {
      ok: false,
      error: error.message || "Não foi possível vincular o gestor.",
    };
  }

  revalidatePath("/hub");
  revalidatePath("/configuracoes");
  return { ok: true, data: rpcResult };
}

export async function cancelInvitationByAdminAction(invitationId) {
  const { supabase } = await requireSuperAdmin();

  if (!invitationId) {
    return { ok: false, error: "Convite inválido." };
  }

  const { error } = await supabase
    .from("club_invitations")
    .delete()
    .eq("id", invitationId)
    .is("accepted_at", null);

  if (error) {
    return { ok: false, error: "Não foi possível cancelar o convite." };
  }

  revalidatePath("/hub");
  revalidatePath("/configuracoes");
  return { ok: true };
}

export async function toggleManagerStatusAction(profileId, ativo) {
  const { user, supabase } = await requireSuperAdmin();

  if (!profileId || profileId === user.id) {
    return {
      ok: false,
      error: "Não é possível desativar sua própria conta de administrador.",
    };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ ativo: Boolean(ativo) })
    .eq("id", profileId);

  if (error) {
    return {
      ok: false,
      error: "Não foi possível atualizar o status do gestor.",
    };
  }

  revalidatePath("/hub");
  revalidatePath("/configuracoes");
  return { ok: true };
}
