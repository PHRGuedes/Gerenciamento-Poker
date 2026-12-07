"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function revalidateTeamPaths() {
  revalidatePath("/configuracoes");
  revalidatePath("/hub");
  revalidatePath("/mesas");
  revalidatePath("/financeiro");
  revalidatePath("/movimentacoes");
}

export async function inviteClubManagerAction(data) {
  const { clubId, supabase } = await requireManager();

  const email = String(data?.email ?? "").trim().toLowerCase();
  const nome = String(data?.nome ?? "").trim();
  const nick = String(data?.nick ?? "").trim();
  const role = data?.role === "socio_gestor" ? "socio_gestor" : "gestor";

  if (!EMAIL_REGEX.test(email)) {
    return {
      ok: false,
      error: "Informe um endereço de e-mail válido.",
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
      error: error.message || "Não foi possível enviar o convite.",
    };
  }

  revalidateTeamPaths();
  return { ok: true, data: rpcResult };
}

export async function toggleClubManagerStatusAction(profileId, ativo) {
  const { user, supabase } = await requireManager();

  if (!profileId || profileId === user.id) {
    return {
      ok: false,
      error: "Não é possível alterar o status da sua própria conta.",
    };
  }

  const { error } = await supabase.rpc("toggle_club_manager_status", {
    p_profile_id: profileId,
    p_ativo: Boolean(ativo),
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Não foi possível atualizar o status do gestor.",
    };
  }

  revalidateTeamPaths();
  return { ok: true };
}

export async function unlinkClubManagerAction(profileId) {
  const { user, supabase } = await requireManager();

  if (!profileId || profileId === user.id) {
    return {
      ok: false,
      error: "Não é possível remover sua própria conta do clube.",
    };
  }

  const { error } = await supabase.rpc("unlink_club_manager", {
    p_profile_id: profileId,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Não foi possível remover o gestor do clube.",
    };
  }

  revalidateTeamPaths();
  return { ok: true };
}

export async function cancelClubInvitationAction(invitationId) {
  const { clubId, supabase } = await requireManager();

  if (!invitationId) {
    return {
      ok: false,
      error: "Convite inválido.",
    };
  }

  const { error } = await supabase
    .from("club_invitations")
    .delete()
    .eq("id", invitationId)
    .eq("club_id", clubId)
    .is("accepted_at", null);

  if (error) {
    return {
      ok: false,
      error: "Não foi possível cancelar o convite pendente.",
    };
  }

  revalidateTeamPaths();
  return { ok: true };
}
