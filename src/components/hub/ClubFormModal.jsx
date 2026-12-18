"use client";

import { useRef, useState } from "react";
import { AlertCircle, Building2, Check } from "lucide-react";
import { createClubAction, updateClubByAdminAction } from "@/actions/hub";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/ToastProvider";
import {
  CLUB_FEATURES_META,
  CLUB_THEMES,
  DEFAULT_CLUB_FEATURES,
  normalizeClubFeatures,
} from "@/lib/clubs/theme";

const TIPO_OPTIONS = [
  { value: "online", label: "Clube Online (App)" },
  { value: "fisica", label: "Casa Física (Ao Vivo)" },
  { value: "hibrida", label: "Híbrida (Online + Física)" },
];

const PLANO_OPTIONS = [
  { value: "basico", label: "Plano Básico" },
  { value: "completo", label: "Plano Completo" },
  { value: "personalizado", label: "Personalizado" },
];

export function ClubFormModal({ isOpen, onClose, club, onSuccess }) {
  const toast = useToast();
  const isEditing = Boolean(club?.id);

  const [formData, setFormData] = useState({
    nome: club?.nome ?? "",
    tipo_operacao: club?.tipo_operacao ?? "online",
    plataforma: club?.plataforma ?? "Suprema",
    id_suprema: club?.id_suprema ?? "",
    chave_pix: club?.chave_pix ?? "",
    theme_color: club?.theme_color ?? "emerald",
    plano: club?.plano ?? "completo",
    rake_padrao_percent:
      club?.rake_padrao_percent != null
        ? String(Number(club.rake_padrao_percent))
        : "5",
    cucurucho_padrao:
      club?.cucurucho_padrao != null
        ? String(Number(club.cucurucho_padrao))
        : "3",
    features: normalizeClubFeatures(club?.features ?? DEFAULT_CLUB_FEATURES),
  });

  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  function handleChange(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (formError) setFormError(null);
  }

  function toggleFeature(key) {
    setFormData((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        [key]: !prev.features[key],
      },
    }));
  }

  function applyFeaturePreset(preset) {
    if (preset === "all_ready") {
      setFormData((prev) => ({
        ...prev,
        features: {
          ...prev.features,
          dashboard: true,
          jogadores: true,
          movimentacoes: true,
          mesas: true,
          financeiro: true,
          configuracoes: true,
          fiado: true,
          conciliacao: true,
          aging: true,
          exportacao: true,
          auditoria: true,
        },
      }));
    } else if (preset === "minimal") {
      setFormData((prev) => ({
        ...prev,
        features: {
          ...prev.features,
          dashboard: true,
          jogadores: true,
          movimentacoes: true,
          mesas: false,
          financeiro: false,
          configuracoes: true,
          fiado: false,
          conciliacao: false,
          aging: false,
          exportacao: false,
          auditoria: false,
        },
      }));
    }
  }

  const menuFeatures = CLUB_FEATURES_META.filter((f) => f.group === "menu");
  const coreFeatures = CLUB_FEATURES_META.filter((f) => f.group === "feature");
  const futureFeatures = CLUB_FEATURES_META.filter((f) => f.group === "future");

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitLock.current) return;

    if (!formData.nome.trim()) {
      setFormError("Informe o nome da casa de poker.");
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    setFormError(null);

    try {
      const result = isEditing
        ? await updateClubByAdminAction(club.id, formData)
        : await createClubAction(formData);

      if (!result?.ok) {
        const message =
          result?.error || "Não foi possível salvar a casa de poker.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        isEditing
          ? `Casa "${result.data.nome}" atualizada!`
          : `Casa "${result.data.nome}" criada com sucesso!`
      );
      onSuccess?.(result.data, isEditing);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao salvar a casa.";
      setFormError(message);
      toast.error(message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title={isEditing ? `Configurar — ${club.nome}` : "Nova Casa de Poker"}
      description="Defina identidade visual, regras padrão e quais módulos (feature flags) ficam ativos nesta casa."
      size="lg"
      footer={
        <>
          <Button
            variant="secondary"
            size="md"
            disabled={submitting}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="club-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>{isEditing ? "Salvar Casa" : "Criar Casa"}</span>
          </Button>
        </>
      }
    >
      <form id="club-form" onSubmit={handleSubmit} className="space-y-5">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Nome da Casa / Clube *"
            name="nome"
            required
            placeholder="Ex.: Golden Poker Club"
            value={formData.nome}
            onChange={(e) => handleChange("nome", e.target.value)}
            disabled={submitting}
          />

          <Select
            label="Tipo de Operação"
            name="tipo_operacao"
            options={TIPO_OPTIONS}
            value={formData.tipo_operacao}
            onChange={(e) => handleChange("tipo_operacao", e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Plataforma / Local"
            name="plataforma"
            placeholder="Ex.: Suprema / Presencial"
            value={formData.plataforma}
            onChange={(e) => handleChange("plataforma", e.target.value)}
            disabled={submitting}
          />

          <Input
            label="ID do Clube (se online)"
            name="id_suprema"
            placeholder="Ex.: 66724"
            inputClassName="font-mono"
            value={formData.id_suprema}
            onChange={(e) => handleChange("id_suprema", e.target.value)}
            disabled={submitting}
          />

          <Select
            label="Plano"
            name="plano"
            options={PLANO_OPTIONS}
            value={formData.plano}
            onChange={(e) => handleChange("plano", e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Chave Pix da Casa"
            name="chave_pix"
            placeholder="CPF, CNPJ, e-mail ou aleatória"
            value={formData.chave_pix}
            onChange={(e) => handleChange("chave_pix", e.target.value)}
            disabled={submitting}
          />

          <Input
            label="Rake Padrão (%)"
            name="rake_padrao_percent"
            type="number"
            min="0"
            max="100"
            step="0.1"
            inputClassName="money"
            value={formData.rake_padrao_percent}
            onChange={(e) =>
              handleChange("rake_padrao_percent", e.target.value)
            }
            disabled={submitting}
          />

          <Input
            label="Cucurucho Padrão (R$)"
            name="cucurucho_padrao"
            type="number"
            min="0"
            step="0.01"
            inputClassName="money"
            value={formData.cucurucho_padrao}
            onChange={(e) => handleChange("cucurucho_padrao", e.target.value)}
            disabled={submitting}
          />
        </div>

        {/* Paleta visual do clube */}
        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-zinc-300">
            Cor Principal da Casa (Tema)
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {Object.values(CLUB_THEMES).map((theme) => {
              const selected = formData.theme_color === theme.key;
              return (
                <button
                  key={theme.key}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleChange("theme_color", theme.key)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    selected
                      ? "border-zinc-400 bg-zinc-800 text-zinc-100"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <span
                    className={`h-3.5 w-3.5 shrink-0 rounded-full ${theme.swatch}`}
                  />
                  <span className="truncate">{theme.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Feature Flags / Visibilidade por clube */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-zinc-200">
                Personalização de Visibilidade (Somente Admin Geral)
              </p>
              <p className="text-[11px] text-zinc-500">
                Escolha exatamente quais abas do menu e funcionalidades ficam
                visíveis para este clube.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => applyFeaturePreset("all_ready")}
                className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
              >
                Liberar tudo
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => applyFeaturePreset("minimal")}
                className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
              >
                Essencial
              </button>
            </div>
          </div>

          {[
            { title: "Abas do Menu Lateral", items: menuFeatures },
            { title: "Funcionalidades Internas", items: coreFeatures },
            { title: "Módulos Futuros", items: futureFeatures },
          ].map((section) => (
            <fieldset key={section.title} className="space-y-2">
              <legend className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {section.title}
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {section.items.map((feat) => {
                  const active = Boolean(formData.features?.[feat.key]);
                  return (
                    <button
                      key={feat.key}
                      type="button"
                      disabled={submitting}
                      onClick={() => toggleFeature(feat.key)}
                      className={`flex cursor-pointer items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-emerald-500/40 bg-emerald-500/10 text-zinc-100"
                          : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold">
                            {feat.label}
                          </span>
                          {!feat.ready && (
                            <Badge variant="neutral">Futuro</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          {feat.description}
                        </p>
                      </div>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          active
                            ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                            : "border-zinc-700 bg-zinc-900"
                        }`}
                      >
                        {active && (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </form>
    </Modal>
  );
}
