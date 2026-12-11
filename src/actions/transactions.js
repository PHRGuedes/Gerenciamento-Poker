"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";

function parsePositiveAmount(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return NaN;
  }

  if (typeof rawValue === "number") {
    return Math.round(rawValue * 100) / 100;
  }

  const text = String(rawValue).trim();
  if (!text) return NaN;

  let normalized = text.replace(/\s+/g, "");
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }

  const parsed = Number(normalized);
  if (Number.isNaN(parsed)) return NaN;
  return Math.round(parsed * 100) / 100;
}

function revalidateFinanceRoutes() {
  revalidatePath("/movimentacoes");
  revalidatePath("/jogadores");
  revalidatePath("/dashboard");
}

export async function sendChipsAction({
  player_id,
  valor,
  pago,
  valor_pago = 0,
  observacoes = "",
  forcar_limite = true,
}) {
  const { clubId, features, supabase } = await requireManager();

  if (!player_id) {
    return {
      ok: false,
      error: "Selecione um jogador para enviar fichas.",
    };
  }

  const parsedValue = parsePositiveAmount(valor);
  if (Number.isNaN(parsedValue) || parsedValue <= 0) {
    return {
      ok: false,
      error: "Informe um valor de fichas maior que zero.",
    };
  }

  if (typeof pago !== "boolean") {
    return {
      ok: false,
      error: "Informe se esta entrada de fichas já foi paga via Pix.",
    };
  }

  const parsedPaid =
    valor_pago === 0 || valor_pago === "" || valor_pago === null || valor_pago === undefined
      ? 0
      : parsePositiveAmount(valor_pago);

  if (Number.isNaN(parsedPaid) || parsedPaid < 0) {
    return {
      ok: false,
      error: "O valor já pago deve ser igual ou maior que zero.",
    };
  }

  if (!pago && parsedPaid > parsedValue) {
    return {
      ok: false,
      error: "O valor já pago não pode ser maior que o total de fichas enviadas.",
    };
  }

  const isFullyPaid = pago || parsedPaid >= parsedValue;

  if (!isFullyPaid && features?.fiado === false) {
    return {
      ok: false,
      error: "O módulo de fiado está desativado para este clube.",
    };
  }

  const { data: playerCheck } = await supabase
    .from("players")
    .select("id")
    .eq("id", player_id)
    .eq("club_id", clubId)
    .maybeSingle();

  if (!playerCheck) {
    return {
      ok: false,
      error: "Jogador não encontrado neste clube.",
    };
  }

  const tipo = isFullyPaid ? "buyin_pix" : "buyin_fiado";

  const { data, error } = await supabase.rpc("registrar_movimentacao", {
    p_player_id: player_id,
    p_tipo: tipo,
    p_valor: parsedValue,
    p_observacoes: String(observacoes ?? "").trim() || null,
    p_forcar_limite: Boolean(forcar_limite),
    p_valor_pago: isFullyPaid ? 0 : parsedPaid,
    p_gerar_saque_pix: true,
    p_abater_fiado: true,
  });

  if (error) {
    return {
      ok: false,
      error:
        error.message ||
        "Não foi possível registrar o envio de fichas. Tente novamente.",
    };
  }

  revalidateFinanceRoutes();

  return {
    ok: true,
    data,
  };
}

export async function registerCashoutOrPaymentAction({
  player_id,
  tipo,
  valor,
  gerar_saque_pix = true,
  abater_fiado = true,
  observacoes = "",
}) {
  const { clubId, features, supabase } = await requireManager();

  if (!player_id) {
    return {
      ok: false,
      error: "Selecione um jogador para continuar.",
    };
  }

  if (tipo !== "cashout" && tipo !== "pagamento_fiado") {
    return {
      ok: false,
      error: "Tipo de operação inválido. Utilize Saque ou Pagamento de Fiado.",
    };
  }

  if (tipo === "pagamento_fiado" && features?.fiado === false) {
    return {
      ok: false,
      error: "O módulo de fiado está desativado para este clube.",
    };
  }

  const { data: playerCheck } = await supabase
    .from("players")
    .select("id")
    .eq("id", player_id)
    .eq("club_id", clubId)
    .maybeSingle();

  if (!playerCheck) {
    return {
      ok: false,
      error: "Jogador não encontrado neste clube.",
    };
  }

  const parsedValue = parsePositiveAmount(valor);
  if (Number.isNaN(parsedValue) || parsedValue <= 0) {
    return {
      ok: false,
      error: "Informe um valor maior que zero.",
    };
  }

  const { data, error } = await supabase.rpc("registrar_movimentacao", {
    p_player_id: player_id,
    p_tipo: tipo,
    p_valor: parsedValue,
    p_observacoes: String(observacoes ?? "").trim() || null,
    p_forcar_limite: false,
    p_valor_pago: 0,
    p_gerar_saque_pix: tipo === "cashout" ? Boolean(gerar_saque_pix) : true,
    p_abater_fiado: tipo === "cashout" ? Boolean(abater_fiado) : true,
  });

  if (error) {
    return {
      ok: false,
      error:
        error.message ||
        "Não foi possível registrar a movimentação. Tente novamente.",
    };
  }

  revalidateFinanceRoutes();

  return {
    ok: true,
    data,
  };
}

export async function markEntryAsPaidAction(transactionId, metodo = "pix") {
  const { supabase } = await requireManager();

  if (!transactionId) {
    return {
      ok: false,
      error: "Entrada de fichas inválida.",
    };
  }

  const normalizedMetodo = metodo === "fichas" ? "fichas" : "pix";

  const { data, error } = await supabase.rpc("marcar_entrada_paga", {
    p_transaction_id: transactionId,
    p_metodo: normalizedMetodo,
  });

  if (error) {
    return {
      ok: false,
      error:
        error.message ||
        "Não foi possível marcar esta entrada como paga. Tente novamente.",
    };
  }

  revalidateFinanceRoutes();

  return {
    ok: true,
    data,
  };
}

export async function confirmWithdrawalAction(transactionId) {
  const { supabase } = await requireManager();

  if (!transactionId) {
    return {
      ok: false,
      error: "Saque inválido para confirmação.",
    };
  }

  const { data, error } = await supabase.rpc("confirmar_saque_pix", {
    p_transaction_id: transactionId,
  });

  if (error) {
    return {
      ok: false,
      error:
        error.message ||
        "Não foi possível confirmar o saque Pix. Tente novamente.",
    };
  }

  revalidateFinanceRoutes();

  return {
    ok: true,
    data,
  };
}

export async function editTransactionAction({
  transaction_id,
  player_id,
  tipo,
  valor,
  valor_pago = 0,
  gerar_saque_pix = true,
  abater_fiado = true,
  observacoes = "",
}) {
  const { supabase } = await requireManager();

  if (!transaction_id || !player_id) {
    return {
      ok: false,
      error: "Lançamento ou jogador inválido para edição.",
    };
  }

  const parsedValue = parsePositiveAmount(valor);
  if (Number.isNaN(parsedValue) || parsedValue <= 0) {
    return {
      ok: false,
      error: "Informe um valor maior que zero.",
    };
  }

  const parsedPaid =
    valor_pago === 0 || valor_pago === "" || valor_pago === null || valor_pago === undefined
      ? 0
      : parsePositiveAmount(valor_pago);

  if (Number.isNaN(parsedPaid) || parsedPaid < 0) {
    return {
      ok: false,
      error: "O valor já pago deve ser igual ou maior que zero.",
    };
  }

  if (tipo === "buyin_fiado" && parsedPaid >= parsedValue) {
    return {
      ok: false,
      error: "Em lançamento fiado/parcial, o valor já pago deve ser menor que o total.",
    };
  }

  const { data, error } = await supabase.rpc("editar_movimentacao", {
    p_transaction_id: transaction_id,
    p_player_id: player_id,
    p_tipo: tipo,
    p_valor: parsedValue,
    p_valor_pago: tipo === "buyin_fiado" ? parsedPaid : 0,
    p_gerar_saque_pix: tipo === "cashout" ? Boolean(gerar_saque_pix) : true,
    p_observacoes: String(observacoes ?? "").trim() || null,
    p_abater_fiado: tipo === "cashout" ? Boolean(abater_fiado) : true,
  });

  if (error) {
    return {
      ok: false,
      error:
        error.message ||
        "Não foi possível editar o lançamento. Tente novamente.",
    };
  }

  revalidateFinanceRoutes();

  return {
    ok: true,
    data,
  };
}

export async function deleteTransactionAction(transactionId) {
  const { clubId, supabase } = await requireManager();

  if (!transactionId) {
    return {
      ok: false,
      error: "Lançamento inválido para exclusão.",
    };
  }

  const { data: tx, error: fetchError } = await supabase
    .from("transactions")
    .select("id, player_id")
    .eq("id", transactionId)
    .eq("club_id", clubId)
    .single();

  if (fetchError || !tx) {
    return {
      ok: false,
      error: "Lançamento não encontrado ou já excluído.",
    };
  }

  const { error: deleteError } = await supabase
    .from("transactions")
    .delete()
    .eq("id", transactionId)
    .eq("club_id", clubId);

  if (deleteError) {
    return {
      ok: false,
      error:
        deleteError.message ||
        "Não foi possível excluir o lançamento. Tente novamente.",
    };
  }

  const { error: recalcError } = await supabase.rpc("recalcular_jogador", {
    p_player_id: tx.player_id,
  });

  if (recalcError) {
    return {
      ok: false,
      error:
        recalcError.message ||
        "Lançamento removido, mas houve erro ao recalcular o saldo do jogador.",
    };
  }

  revalidateFinanceRoutes();

  return { ok: true };
}
