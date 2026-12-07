"use server";

import { revalidatePath } from "next/cache";
import { requireManager } from "@/lib/auth/require-manager";

function parseDecimal(rawValue) {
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

export async function updateClubSettingsAction(data) {
  const { supabase, clubId } = await requireManager();

  const fieldErrors = {};

  const nomeClube = String(data?.nome_clube ?? "").trim();
  const idSuprema = String(data?.id_suprema ?? "").trim();
  const plataforma = String(data?.plataforma ?? "").trim();
  const chavePix = String(data?.chave_pix ?? "").trim();
  const rakePadrao = parseDecimal(data?.rake_padrao_percent);
  const cucuruchoPadrao = parseDecimal(data?.cucurucho_padrao);
  const divisaoDefinida = Boolean(data?.divisao_socios_definida);

  if (!nomeClube) {
    fieldErrors.nome_clube = "Informe o nome do clube.";
  }

  if (!idSuprema) {
    fieldErrors.id_suprema = "Informe o ID do clube na Suprema.";
  }

  if (!plataforma) {
    fieldErrors.plataforma = "Informe a plataforma.";
  }

  if (!chavePix) {
    fieldErrors.chave_pix = "Informe a chave Pix oficial do clube.";
  }

  if (Number.isNaN(rakePadrao) || rakePadrao < 0 || rakePadrao > 100) {
    fieldErrors.rake_padrao_percent =
      "O rake padrão deve estar entre 0% e 100%.";
  }

  if (Number.isNaN(cucuruchoPadrao) || cucuruchoPadrao < 0) {
    fieldErrors.cucurucho_padrao =
      "O cucurucho padrão deve ser maior ou igual a zero.";
  }

  const rawPartners = Array.isArray(data?.divisao_socios_json)
    ? data.divisao_socios_json
    : [];

  const sanitizedPartners = rawPartners
    .map((item) => ({
      nome: String(item?.nome ?? "").trim(),
      percentual: Math.round(parseDecimal(item?.percentual) * 100) / 100,
    }))
    .filter((item) => item.nome || !Number.isNaN(item.percentual));

  if (divisaoDefinida) {
    if (sanitizedPartners.length === 0) {
      fieldErrors.divisao_socios_json =
        "Adicione pelo menos um sócio para ativar a divisão societária.";
    } else {
      const hasInvalidEntry = sanitizedPartners.some(
        (p) => !p.nome || Number.isNaN(p.percentual) || p.percentual <= 0
      );

      if (hasInvalidEntry) {
        fieldErrors.divisao_socios_json =
          "Preencha o nome e um percentual maior que 0% para todos os sócios.";
      } else {
        const totalPercent = sanitizedPartners.reduce(
          (sum, p) => sum + p.percentual,
          0
        );

        if (Math.abs(totalPercent - 100) > 0.01) {
          fieldErrors.divisao_socios_json = `A soma dos percentuais deve ser exatamente 100% (soma atual: ${totalPercent.toFixed(
            2
          )}%).`;
        }
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error:
        fieldErrors.divisao_socios_json ||
        "Revise os campos destacados antes de salvar as configurações.",
      fieldErrors,
    };
  }

  const { data: updated, error } = await supabase
    .from("clubs")
    .update({
      nome: nomeClube,
      id_suprema: idSuprema,
      plataforma,
      chave_pix: chavePix,
      rake_padrao_percent: Math.round(rakePadrao * 100) / 100,
      cucurucho_padrao: Math.round(cucuruchoPadrao * 100) / 100,
      divisao_socios_definida: divisaoDefinida,
      divisao_socios_json: divisaoDefinida ? sanitizedPartners : [],
    })
    .eq("id", clubId)
    .select("*")
    .single();

  if (error) {
    return {
      ok: false,
      error: "Não foi possível salvar as configurações do clube.",
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/hub");
  revalidatePath("/configuracoes");
  revalidatePath("/jogadores");
  revalidatePath("/mesas");
  revalidatePath("/financeiro");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: {
      ...updated,
      nome_clube: updated.nome,
    },
  };
}
