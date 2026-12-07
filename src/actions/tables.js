"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";

function parseDecimalInput(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return NaN;
  }

  if (typeof rawValue === "number") {
    return rawValue;
  }

  const text = String(rawValue).trim();
  if (!text) return NaN;

  let normalized = text.replace(/\s+/g, "");
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }

  return Number(normalized);
}

function validateTableSpecs(data) {
  const fieldErrors = {};

  const modalidade = String(data?.modalidade ?? "").trim();
  const tipoJogo = String(data?.tipo_jogo ?? "").trim();
  const blindsOuBuyin = String(data?.blinds_ou_buyin ?? "").trim();
  const cucurucho = parseDecimalInput(data?.cucurucho_valor);
  const rakePercent = parseDecimalInput(data?.rake_percent);

  if (!modalidade) {
    fieldErrors.modalidade = "Informe a modalidade (ex.: Texas Hold'em, Omaha).";
  }

  if (!tipoJogo) {
    fieldErrors.tipo_jogo = "Informe o tipo de jogo (ex.: Cash Game, Sit & Go).";
  }

  if (!blindsOuBuyin) {
    fieldErrors.blinds_ou_buyin = "Informe os blinds ou o valor de buy-in.";
  }

  if (Number.isNaN(cucurucho) || cucurucho < 0) {
    fieldErrors.cucurucho_valor =
      "O valor do cucurucho deve ser maior ou igual a zero.";
  }

  if (Number.isNaN(rakePercent) || rakePercent < 0 || rakePercent > 100) {
    fieldErrors.rake_percent = "O percentual de rake deve estar entre 0 e 100.";
  }

  return {
    fieldErrors,
    specs: {
      modalidade,
      tipo_jogo: tipoJogo,
      blinds_ou_buyin: blindsOuBuyin,
      cucurucho_valor: Math.round(cucurucho * 100) / 100,
      rake_percent: Math.round(rakePercent * 100) / 100,
    },
  };
}

export async function createTemplateAction(data) {
  const { clubId, supabase } = await requireManager();

  const nomeModelo = String(data?.nome_modelo ?? "").trim();
  const observacoes = String(data?.observacoes ?? "").trim();
  const { fieldErrors, specs } = validateTableSpecs(data);

  if (!nomeModelo) {
    fieldErrors.nome_modelo = "Informe um nome para o modelo de mesa.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Revise os campos destacados antes de salvar o modelo.",
      fieldErrors,
    };
  }

  const { data: created, error } = await supabase
    .from("table_templates")
    .insert({
      club_id: clubId,
      nome_modelo: nomeModelo,
      ...specs,
      observacoes: observacoes || null,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `Já existe um modelo salvo com o nome "${nomeModelo}".`,
        fieldErrors: {
          nome_modelo: "Escolha outro nome para este modelo.",
        },
      };
    }

    return {
      ok: false,
      error: "Não foi possível salvar o modelo de mesa. Tente novamente.",
    };
  }

  revalidatePath("/mesas");

  return {
    ok: true,
    data: created,
  };
}

export async function deleteTemplateAction(id) {
  const { clubId, supabase } = await requireManager();

  if (!id) {
    return {
      ok: false,
      error: "Modelo inválido para exclusão.",
    };
  }

  const { error } = await supabase
    .from("table_templates")
    .delete()
    .eq("id", id)
    .eq("club_id", clubId);

  if (error) {
    return {
      ok: false,
      error: "Não foi possível excluir o modelo selecionado.",
    };
  }

  revalidatePath("/mesas");

  return {
    ok: true,
  };
}

export async function openTableAction(data) {
  const { user, clubId, supabase } = await requireManager();

  const nomeMesa = String(data?.nome_mesa ?? "").trim();
  const observacoesAbertura = String(data?.observacoes_abertura ?? "").trim();
  const salvarComoModelo = Boolean(data?.salvar_como_modelo);
  const nomeModelo = String(data?.nome_modelo ?? "").trim();
  let templateId = data?.template_id ? String(data.template_id).trim() : null;

  const { fieldErrors, specs } = validateTableSpecs(data);

  if (!nomeMesa) {
    fieldErrors.nome_mesa = "Informe o nome ou identificação da mesa.";
  }

  if (salvarComoModelo && !nomeModelo) {
    fieldErrors.nome_modelo =
      "Informe o nome do modelo para salvá-lo como preset reutilizável.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Revise os campos destacados antes de abrir a mesa.",
      fieldErrors,
    };
  }

  let createdTemplate = null;

  if (salvarComoModelo) {
    const { data: newTemplate, error: templateError } = await supabase
      .from("table_templates")
      .insert({
        club_id: clubId,
        nome_modelo: nomeModelo,
        ...specs,
        observacoes: observacoesAbertura || null,
      })
      .select("*")
      .single();

    if (templateError) {
      if (templateError.code === "23505") {
        return {
          ok: false,
          error: `Já existe um modelo salvo chamado "${nomeModelo}".`,
          fieldErrors: {
            nome_modelo: "Já existe um modelo com este nome.",
          },
        };
      }

      return {
        ok: false,
        error: "Não foi possível salvar o novo modelo de mesa.",
      };
    }

    createdTemplate = newTemplate;
    templateId = newTemplate.id;
  }

  const { data: createdTable, error: tableError } = await supabase
    .from("poker_tables")
    .insert({
      club_id: clubId,
      template_id: templateId || null,
      nome_mesa: nomeMesa,
      ...specs,
      status: "aberta",
      rake_gerado: 0,
      observacoes_abertura: observacoesAbertura || null,
      opened_by: user.id,
      opened_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (tableError) {
    return {
      ok: false,
      error: "Não foi possível abrir a mesa. Tente novamente.",
    };
  }

  revalidatePath("/mesas");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: createdTable,
    createdTemplate,
  };
}

export async function closeTableAction({
  tableId,
  rake_gerado,
  observacoes_fechamento = "",
}) {
  const { user, clubId, supabase } = await requireManager();

  if (!tableId) {
    return {
      ok: false,
      error: "Mesa inválida para fechamento.",
    };
  }

  const parsedRake = parseDecimalInput(rake_gerado);
  if (Number.isNaN(parsedRake) || parsedRake < 0) {
    return {
      ok: false,
      error: "Informe o valor de rake gerado maior ou igual a zero.",
    };
  }

  const normalizedRake = Math.round(parsedRake * 100) / 100;
  const observacoes = String(observacoes_fechamento ?? "").trim();

  const { data: updated, error } = await supabase
    .from("poker_tables")
    .update({
      status: "encerrada",
      rake_gerado: normalizedRake,
      observacoes_fechamento: observacoes || null,
      closed_by: user.id,
      closed_at: new Date().toISOString(),
    })
    .eq("id", tableId)
    .eq("club_id", clubId)
    .eq("status", "aberta")
    .select("*")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: "Não foi possível fechar a mesa. Tente novamente.",
    };
  }

  if (!updated) {
    return {
      ok: false,
      error: "Esta mesa não foi encontrada ou já foi encerrada anteriormente.",
    };
  }

  revalidatePath("/mesas");
  revalidatePath("/financeiro");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: updated,
  };
}
