"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";
import {
  parseCurrencyAmount,
  parseLocaleNumber,
  round2,
} from "@/lib/utils/numbers";

const ALLOWED_CATEGORIES = new Set([
  "diamantes_suprema",
  "taxa_liga",
  "rakeback_promocional",
  "outros",
]);

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function createExpenseAction(data) {
  const { user, clubId, supabase } = await requireManager();

  const fieldErrors = {};
  const descricao = String(data?.descricao ?? "").trim();
  const categoria = String(data?.categoria ?? "").trim();
  const dataDespesa = String(data?.data_despesa ?? "").trim();
  const observacoes = String(data?.observacoes ?? "").trim();
  const paga = data?.paga === undefined ? false : Boolean(data.paga);
  const valor = parseCurrencyAmount(data?.valor);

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
  const valor = parseCurrencyAmount(data?.valor);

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

export async function saveBankReconciliationAction(data) {
  const { user, clubId, features, supabase } = await requireManager();

  if (features?.conciliacao === false) {
    return {
      ok: false,
      error: "A conciliação bancária está desativada para este clube.",
    };
  }

  const saldoInformado = parseLocaleNumber(data?.saldo_banco_informado, {
    round: true,
  });
  const observacoes = String(data?.observacoes ?? "").trim();

  if (Number.isNaN(saldoInformado)) {
    return {
      ok: false,
      error: "Informe o saldo real atual da conta Pix do clube.",
    };
  }

  const { data: summary, error: summaryError } = await supabase.rpc(
    "get_dashboard_summary",
    { p_club_id: clubId }
  );

  if (summaryError) {
    return {
      ok: false,
      error: "Não foi possível calcular o caixa do sistema para conciliar.",
    };
  }

  const entradasPix = Number(summary?.entradas_pix ?? 0);
  const saquesPagos = Number(summary?.saques_pagos ?? 0);
  const totalDespesas = Number(summary?.total_despesas ?? 0);
  const despesasPagas = Number(summary?.despesas_pagas ?? totalDespesas);
  const totalRetiradas = Number(summary?.total_retiradas ?? 0);

  const caixaCalculado = round2(
    entradasPix - saquesPagos - despesasPagas - totalRetiradas
  );
  const diferenca = round2(saldoInformado - caixaCalculado);

  const { data: created, error } = await supabase
    .from("bank_reconciliations")
    .insert({
      club_id: clubId,
      saldo_banco_informado: saldoInformado,
      caixa_calculado: caixaCalculado,
      diferenca,
      observacoes: observacoes || null,
      reconciled_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: "Não foi possível salvar a conciliação bancária.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/financeiro");

  return {
    ok: true,
    data: created,
  };
}
