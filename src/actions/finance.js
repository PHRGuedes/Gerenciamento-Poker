"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";

const ALLOWED_CATEGORIES = new Set([
  "diamantes_suprema",
  "taxa_liga",
  "rakeback_promocional",
  "outros",
]);

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

export async function createExpenseAction(data) {
  const { user, clubId, supabase } = await requireManager();

  const fieldErrors = {};
  const descricao = String(data?.descricao ?? "").trim();
  const categoria = String(data?.categoria ?? "").trim();
  const dataDespesa = String(data?.data_despesa ?? "").trim();
  const observacoes = String(data?.observacoes ?? "").trim();
  const paga = data?.paga === undefined ? false : Boolean(data.paga);
  const valor = parsePositiveAmount(data?.valor);

  if (!descricao) {
    fieldErrors.descricao = "Informe a descrição da despesa.";
  }

  if (!ALLOWED_CATEGORIES.has(categoria)) {
    fieldErrors.categoria = "Selecione uma categoria válida.";
  }

  if (Number.isNaN(valor) || valor <= 0) {
    fieldErrors.valor = "Informe um valor maior que zero.";
  }

  if (!ISO_DATE_REGEX.test(dataDespesa)) {
    fieldErrors.data_despesa = "Informe uma data válida.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Revise os campos destacados antes de registrar a despesa.",
      fieldErrors,
    };
  }

  const { data: created, error } = await supabase
    .from("expenses")
    .insert({
      club_id: clubId,
      descricao,
      categoria,
      valor,
      data_despesa: dataDespesa,
      paga,
      observacoes: observacoes || null,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: "Não foi possível registrar a despesa. Tente novamente.",
    };
  }

  revalidatePath("/financeiro");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: created,
  };
}

export async function toggleExpensePaidAction(id, paga) {
  const { clubId, supabase } = await requireManager();

  if (!id || typeof paga !== "boolean") {
    return {
      ok: false,
      error: "Parâmetros inválidos para atualizar o status da despesa.",
    };
  }

  const { data: updated, error } = await supabase
    .from("expenses")
    .update({ paga })
    .eq("id", id)
    .eq("club_id", clubId)
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: "Não foi possível atualizar o status de pagamento da despesa.",
    };
  }

  revalidatePath("/financeiro");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: updated,
  };
}

export async function deleteExpenseAction(id) {
  const { clubId, supabase } = await requireManager();

  if (!id) {
    return {
      ok: false,
      error: "Despesa inválida para exclusão.",
    };
  }

  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("club_id", clubId);

  if (error) {
    return {
      ok: false,
      error: "Não foi possível excluir a despesa.",
    };
  }

  revalidatePath("/financeiro");
  revalidatePath("/mesas");
  revalidatePath("/dashboard");

  return {
    ok: true,
  };
}

export async function createWithdrawalAction(data) {
  const { user, clubId, supabase } = await requireManager();

  const fieldErrors = {};
  const partnerId = data?.partner_id ? String(data.partner_id).trim() : null;
  const nomeSocio = String(data?.nome_socio ?? "").trim();
  const dataRetirada = String(data?.data_retirada ?? "").trim();
  const observacoes = String(data?.observacoes ?? "").trim();
  const tipoRetirada = data?.tipo_retirada === "rake" ? "rake" : "socio";
  const valor = parsePositiveAmount(data?.valor);

  if (!nomeSocio) {
    fieldErrors.nome_socio = "Informe o nome do sócio.";
  }

  if (Number.isNaN(valor) || valor <= 0) {
    fieldErrors.valor = "Informe um valor maior que zero.";
  }

  if (!ISO_DATE_REGEX.test(dataRetirada)) {
    fieldErrors.data_retirada = "Informe uma data válida.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Revise os campos destacados antes de registrar a retirada.",
      fieldErrors,
    };
  }

  const { data: created, error } = await supabase
    .from("partner_withdrawals")
    .insert({
      club_id: clubId,
      partner_id: partnerId || null,
      nome_socio: nomeSocio,
      valor,
      data_retirada: dataRetirada,
      tipo_retirada: tipoRetirada,
      observacoes: observacoes || null,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: "Não foi possível registrar a retirada. Tente novamente.",
    };
  }

  revalidatePath("/financeiro");
  revalidatePath("/mesas");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: created,
  };
}

export async function deleteWithdrawalAction(id) {
  const { clubId, supabase } = await requireManager();

  if (!id) {
    return {
      ok: false,
      error: "Retirada inválida para exclusão.",
    };
  }

  const { error } = await supabase
    .from("partner_withdrawals")
    .delete()
    .eq("id", id)
    .eq("club_id", clubId);

  if (error) {
    return {
      ok: false,
      error: "Não foi possível excluir a retirada.",
    };
  }

  revalidatePath("/financeiro");
  revalidatePath("/mesas");
  revalidatePath("/dashboard");

  return {
    ok: true,
  };
}
