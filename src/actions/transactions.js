"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";
import { captureSafeException } from "@/lib/monitoring/report-error";
import { parseCurrencyAmount } from "@/lib/utils/numbers";

function revalidateFinanceRoutes() {
  revalidatePath("/movimentacoes");
  revalidatePath("/jogadores");
  revalidatePath("/dashboard");
}

async function assertPlayerBelongsToClub(supabase, playerId, clubId) {
  const { data } = await supabase
    .from("players")
    .select("id")
    .eq("id", playerId)
    .eq("club_id", clubId)
    .maybeSingle();

  return Boolean(data);
}

async function assertTransactionBelongsToClub(supabase, transactionId, clubId) {
  const { data } = await supabase
    .from("transactions")
    .select("id")
    .eq("id", transactionId)
    .eq("club_id", clubId)
    .maybeSingle();

  return Boolean(data);
}

export async function sendChipsAction({
  player_id,
  valor,
  pago,
  valor_pago = 0,
  observacoes = "",
}) {
  const { clubId, features, supabase } = await requireManager();

  if (!player_id) {
    return {
      ok: false,
      error: "Selecione um jogador para enviar fichas.",
    };
  }

  const parsedValue = parseCurrencyAmount(valor);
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
      : parseCurrencyAmount(valor_pago);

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

  if (!(await assertPlayerBelongsToClub(supabase, player_id, clubId))) {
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
    p_valor_pago: isFullyPaid ? 0 : parsedPaid,
    p_gerar_saque_pix: true,
    p_abater_fiado: true,
  });

  if (error) {
    captureSafeException(error, {
      action: "sendChipsAction",
      area: "transactions",
      clubId,
      code: error.code,
    });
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

  if (!(await assertPlayerBelongsToClub(supabase, player_id, clubId))) {
    return {
      ok: false,
      error: "Jogador não encontrado neste clube.",
    };
  }

  const parsedValue = parseCurrencyAmount(valor);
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
    p_valor_pago: 0,
    p_gerar_saque_pix: tipo === "cashout" ? Boolean(gerar_saque_pix) : true,
    p_abater_fiado: tipo === "cashout" ? Boolean(abater_fiado) : true,
  });

  if (error) {
    captureSafeException(error, {
      action: "registerCashoutOrPaymentAction",
      area: "transactions",
      clubId,
      code: error.code,
    });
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
  const { clubId, supabase } = await requireManager();

  if (!transactionId) {
    return {
      ok: false,
      error: "Entrada de fichas inválida.",
    };
  }

  if (!(await assertTransactionBelongsToClub(supabase, transactionId, clubId))) {
    return {
      ok: false,
      error: "Entrada de fichas não encontrada neste clube.",
    };
  }

  const normalizedMetodo = metodo === "fichas" ? "fichas" : "pix";

  const { data, error } = await supabase.rpc("marcar_entrada_paga", {
    p_transaction_id: transactionId,
    p_metodo: normalizedMetodo,
    p_club_id: clubId,
  });

  if (error) {
    captureSafeException(error, {
      action: "markEntryAsPaidAction",
      area: "transactions",
      clubId,
      code: error.code,
    });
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
  const { clubId, supabase } = await requireManager();

  if (!transactionId) {
    return {
      ok: false,
      error: "Saque inválido para confirmação.",
    };
  }

  if (!(await assertTransactionBelongsToClub(supabase, transactionId, clubId))) {
    return {
      ok: false,
      error: "Saque não encontrado neste clube.",
    };
  }

  const { data, error } = await supabase.rpc("confirmar_saque_pix", {
    p_transaction_id: transactionId,
    p_club_id: clubId,
  });

  if (error) {
    captureSafeException(error, {
      action: "confirmWithdrawalAction",
      area: "transactions",
      clubId,
      code: error.code,
    });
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
  const { clubId, supabase } = await requireManager();

  if (!transaction_id || !player_id) {
    return {
      ok: false,
      error: "Lançamento ou jogador inválido para edição.",
    };
  }

  const [txInClub, playerInClub] = await Promise.all([
    assertTransactionBelongsToClub(supabase, transaction_id, clubId),
    assertPlayerBelongsToClub(supabase, player_id, clubId),
  ]);

  if (!txInClub) {
    return {
      ok: false,
      error: "Lançamento não encontrado neste clube.",
    };
  }

  if (!playerInClub) {
    return {
      ok: false,
      error: "Jogador não encontrado neste clube.",
    };
  }

  const parsedValue = parseCurrencyAmount(valor);
  if (Number.isNaN(parsedValue) || parsedValue <= 0) {
    return {
      ok: false,
      error: "Informe um valor maior que zero.",
    };
  }

  const parsedPaid =
    valor_pago === 0 || valor_pago === "" || valor_pago === null || valor_pago === undefined
      ? 0
      : parseCurrencyAmount(valor_pago);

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
    p_club_id: clubId,
  });

  if (error) {
    captureSafeException(error, {
      action: "editTransactionAction",
      area: "transactions",
      clubId,
      code: error.code,
    });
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

  const { error } = await supabase.rpc("excluir_movimentacao", {
    p_transaction_id: transactionId,
    p_club_id: clubId,
  });

  if (error) {
    captureSafeException(error, {
      action: "deleteTransactionAction",
      area: "transactions",
      clubId,
      code: error.code,
    });
    return {
      ok: false,
      error:
        error.message ||
        "Não foi possível excluir o lançamento. Tente novamente.",
    };
  }

  revalidateFinanceRoutes();

  return { ok: true };
}
