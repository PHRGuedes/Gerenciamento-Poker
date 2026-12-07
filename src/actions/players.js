"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";

const ALLOWED_FUNCTIONS = new Set(["jogador", "gestor", "socio_gestor"]);

function parseNumericValue(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return 0;
  }

  if (typeof rawValue === "number") {
    return rawValue;
  }

  const text = String(rawValue).trim();
  if (!text) return 0;

  let normalized = text.replace(/\s+/g, "");
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }

  return Number(normalized);
}

function validatePlayerData(data) {
  const fieldErrors = {};

  const nome = String(data?.nome ?? "").trim();
  const nick = String(data?.nick ?? "").trim();
  const idSuprema = String(data?.id_suprema ?? "").trim();
  const telefone = String(data?.telefone ?? "").trim();
  const funcao = String(data?.funcao ?? "jogador").trim();
  const observacoes = String(data?.observacoes ?? "").trim();
  const parsedLimite = parseNumericValue(data?.limite_fiado);

  if (!nome) {
    fieldErrors.nome = "Informe o nome do jogador.";
  }

  if (!nick) {
    fieldErrors.nick = "Informe o nick do jogador na Suprema.";
  }

  if (!idSuprema) {
    fieldErrors.id_suprema = "Informe o ID Suprema do jogador.";
  }

  if (!ALLOWED_FUNCTIONS.has(funcao)) {
    fieldErrors.funcao = "Selecione uma função válida.";
  }

  if (Number.isNaN(parsedLimite) || parsedLimite < 0) {
    fieldErrors.limite_fiado =
      "O limite de fiado deve ser um valor numérico maior ou igual a zero.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      valid: false,
      fieldErrors,
      error: "Revise os campos destacados antes de salvar.",
    };
  }

  return {
    valid: true,
    payload: {
      nome,
      nick,
      id_suprema: idSuprema,
      telefone: telefone || null,
      funcao,
      limite_fiado: Math.round(parsedLimite * 100) / 100,
      observacoes: observacoes || null,
    },
  };
}

export async function createPlayerAction(data) {
  const { supabase, clubId } = await requireManager();

  const validation = validatePlayerData(data);
  if (!validation.valid) {
    return {
      ok: false,
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    };
  }

  const { data: created, error } = await supabase
    .from("players")
    .insert({
      club_id: clubId,
      ...validation.payload,
      saldo_atual: 0,
      ativo: true,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `Já existe um jogador cadastrado com o ID Suprema "${validation.payload.id_suprema}".`,
        fieldErrors: {
          id_suprema: "Este ID Suprema já está em uso.",
        },
      };
    }

    return {
      ok: false,
      error: "Não foi possível cadastrar o jogador. Tente novamente.",
    };
  }

  revalidatePath("/jogadores");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: created,
  };
}

export async function updatePlayerAction(id, data) {
  const { supabase, clubId } = await requireManager();

  if (!id) {
    return {
      ok: false,
      error: "Jogador inválido para edição.",
    };
  }

  const validation = validatePlayerData(data);
  if (!validation.valid) {
    return {
      ok: false,
      error: validation.error,
      fieldErrors: validation.fieldErrors,
    };
  }

  // Nunca altera saldo_atual por esta ação (somente via movimentações RPC)
  const { data: updated, error } = await supabase
    .from("players")
    .update({
      nome: validation.payload.nome,
      nick: validation.payload.nick,
      id_suprema: validation.payload.id_suprema,
      telefone: validation.payload.telefone,
      funcao: validation.payload.funcao,
      limite_fiado: validation.payload.limite_fiado,
      observacoes: validation.payload.observacoes,
    })
    .eq("id", id)
    .eq("club_id", clubId)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `Já existe outro jogador cadastrado com o ID Suprema "${validation.payload.id_suprema}".`,
        fieldErrors: {
          id_suprema: "Este ID Suprema já pertence a outro jogador.",
        },
      };
    }

    return {
      ok: false,
      error: "Não foi possível atualizar os dados do jogador. Tente novamente.",
    };
  }

  revalidatePath("/jogadores");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: updated,
  };
}

export async function togglePlayerStatusAction(id, ativo) {
  const { supabase, clubId } = await requireManager();

  if (!id || typeof ativo !== "boolean") {
    return {
      ok: false,
      error: "Parâmetros inválidos para alterar o status do jogador.",
    };
  }

  const { data: updated, error } = await supabase
    .from("players")
    .update({ ativo })
    .eq("id", id)
    .eq("club_id", clubId)
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: "Não foi possível atualizar o status do jogador.",
    };
  }

  revalidatePath("/jogadores");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: updated,
  };
}

export async function getPlayerTransactionsAction(playerId) {
  const { supabase, clubId } = await requireManager();

  if (!playerId) {
    return {
      ok: false,
      error: "Jogador inválido.",
      data: [],
      unpaidEntries: [],
    };
  }

  const [recentResult, unpaidResult] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "id, tipo, valor, valor_abatido_fiado, valor_saque_pix, status_saque, status_pagamento, valor_pago_ou_abatido, observacoes, created_at, paid_at"
      )
      .eq("club_id", clubId)
      .eq("player_id", playerId)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("transactions")
      .select(
        "id, tipo, valor, valor_pago_ou_abatido, status_pagamento, observacoes, created_at"
      )
      .eq("club_id", clubId)
      .eq("player_id", playerId)
      .eq("tipo", "buyin_fiado")
      .eq("status_pagamento", "pendente")
      .order("created_at", { ascending: true }),
  ]);

  if (recentResult.error || unpaidResult.error) {
    return {
      ok: false,
      error: "Não foi possível carregar o histórico de movimentações.",
      data: [],
      unpaidEntries: [],
    };
  }

  return {
    ok: true,
    data: recentResult.data ?? [],
    unpaidEntries: unpaidResult.data ?? [],
  };
}
