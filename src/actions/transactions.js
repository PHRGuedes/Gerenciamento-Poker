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
  observacoes = "",
  forcar_limite = false,
}) {
  const { supabase } = await requireManager();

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

  const tipo = pago ? "buyin_pix" : "buyin_fiado";

  const { data, error } = await supabase.rpc("registrar_movimentacao", {
    p_player_id: player_id,
    p_tipo: tipo,
    p_valor: parsedValue,
    p_observacoes: String(observacoes ?? "").trim() || null,
    p_forcar_limite: Boolean(forcar_limite),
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
  observacoes = "",
}) {
  const { supabase } = await requireManager();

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

export async function markEntryAsPaidAction(transactionId) {
  const { supabase } = await requireManager();

  if (!transactionId) {
    return {
      ok: false,
      error: "Entrada de fichas inválida.",
    };
  }

  const { data, error } = await supabase.rpc("marcar_entrada_paga", {
    p_transaction_id: transactionId,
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
