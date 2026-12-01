"use client";

import { useState } from "react";
import { AlertCircle, BookmarkPlus, Layers, Spade } from "lucide-react";
import { openTableAction } from "@/actions/tables";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";

const MODALITY_SUGGESTIONS = [
  "Texas Hold'em",
  "Omaha",
  "Omaha 5 Cartas",
  "Omaha Hi-Lo",
  "Short Deck",
];

const GAME_TYPE_SUGGESTIONS = [
  "Cash Game",
  "Sit & Go",
  "Torneio (MTT)",
  "Heads-Up",
];

function buildInitialState(initialTemplate, defaults) {
  return {
    template_id: initialTemplate?.id ?? "",
    nome_mesa: initialTemplate ? `${initialTemplate.nome_modelo}` : "",
    modalidade: initialTemplate?.modalidade ?? "Texas Hold'em",
    tipo_jogo: initialTemplate?.tipo_jogo ?? "Cash Game",
    blinds_ou_buyin: initialTemplate?.blinds_ou_buyin ?? "0,50/1,00",
    cucurucho_valor: String(
      Number(initialTemplate?.cucurucho_valor ?? defaults?.cucurucho ?? 3)
    ),
    rake_percent: String(
      Number(initialTemplate?.rake_percent ?? defaults?.rake ?? 5)
    ),
    observacoes_abertura: initialTemplate?.observacoes ?? "",
    salvar_como_modelo: false,
    nome_modelo: "",
  };
}

export function OpenTableModal({
  isOpen,
  onClose,
  templates,
  initialTemplate = null,
  defaults,
  onSuccess,
}) {
  const toast = useToast();
  const [formData, setFormData] = useState(() =>
    buildInitialState(initialTemplate, defaults)
  );
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleFieldChange(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (formError) {
      setFormError(null);
    }
  }

  function handleSelectTemplate(templateId) {
    if (!templateId) {
      setFormData((prev) => ({
        ...prev,
        template_id: "",
      }));
      return;
    }

    const template = templates.find((t) => t.id === templateId);
    if (!template) return;

    setFormData((prev) => ({
      ...prev,
      template_id: template.id,
      nome_mesa: prev.nome_mesa.trim() ? prev.nome_mesa : template.nome_modelo,
      modalidade: template.modalidade,
      tipo_jogo: template.tipo_jogo,
      blinds_ou_buyin: template.blinds_ou_buyin,
      cucurucho_valor: String(Number(template.cucurucho_valor ?? 3)),
      rake_percent: String(Number(template.rake_percent ?? 5)),
      observacoes_abertura: template.observacoes ?? "",
      salvar_como_modelo: false,
      nome_modelo: "",
    }));
    setFieldErrors({});
    setFormError(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const errors = {};
    if (!formData.nome_mesa.trim()) {
      errors.nome_mesa = "Informe o nome da mesa (ex.: Mesa 1 Texas).";
    }
    if (!formData.modalidade.trim()) {
      errors.modalidade = "Informe a modalidade.";
    }
    if (!formData.tipo_jogo.trim()) {
      errors.tipo_jogo = "Informe o tipo de jogo.";
    }
    if (!formData.blinds_ou_buyin.trim()) {
      errors.blinds_ou_buyin = "Informe os blinds ou buy-in.";
    }

    const cucurucho = Number(String(formData.cucurucho_valor).replace(",", "."));
    if (Number.isNaN(cucurucho) || cucurucho < 0) {
      errors.cucurucho_valor = "Informe um valor >= 0.";
    }

    const rake = Number(String(formData.rake_percent).replace(",", "."));
    if (Number.isNaN(rake) || rake < 0 || rake > 100) {
      errors.rake_percent = "Informe um percentual entre 0 e 100.";
    }

    if (formData.salvar_como_modelo && !formData.nome_modelo.trim()) {
      errors.nome_modelo = "Informe o nome para salvar o novo modelo.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Revise os campos destacados para abrir a mesa.");
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    try {
      const result = await openTableAction(formData);

      if (!result?.ok) {
        setFieldErrors(result?.fieldErrors ?? {});
        const message =
          result?.error || "Não foi possível abrir a mesa. Tente novamente.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        result.createdTemplate
          ? `Mesa "${result.data.nome_mesa}" aberta e modelo "${result.createdTemplate.nome_modelo}" salvo!`
          : `Mesa "${result.data.nome_mesa}" aberta com sucesso!`
      );
      onSuccess?.(result.data);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao abrir mesa.";
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  const templateOptions = [
    { value: "", label: "Configuração manual (do zero)" },
    ...templates.map((t) => ({
      value: t.id,
      label: `${t.nome_modelo} (${t.modalidade} • ${t.blinds_ou_buyin})`,
    })),
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title="Abrir Nova Mesa"
      description="Use um modelo salvo para preenchimento instantâneo ou configure uma mesa personalizada."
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
            form="open-table-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            <Spade className="h-4 w-4" aria-hidden="true" />
            <span>Abrir Mesa Agora</span>
          </Button>
        </>
      }
    >
      <form id="open-table-form" onSubmit={handleSubmit} className="space-y-4">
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

        {/* Seletor rápido de modelo salvo */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preenchimento Rápido por Modelo</span>
          </div>
          <Select
            aria-label="Selecionar modelo de mesa salvo"
            options={templateOptions}
            value={formData.template_id}
            onChange={(event) => handleSelectTemplate(event.target.value)}
            disabled={submitting}
          />
        </div>

        <Input
          label="Nome / Identificação da Mesa *"
          name="nome_mesa"
          required
          placeholder="Ex.: Mesa 01 — Texas 0,50/1"
          value={formData.nome_mesa}
          onChange={(event) =>
            handleFieldChange("nome_mesa", event.target.value)
          }
          error={fieldErrors.nome_mesa}
          disabled={submitting}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Input
              label="Modalidade *"
              name="modalidade"
              list="modalidade-suggestions"
              required
              placeholder="Ex.: Texas Hold'em, Omaha 5 cartas"
              value={formData.modalidade}
              onChange={(event) =>
                handleFieldChange("modalidade", event.target.value)
              }
              error={fieldErrors.modalidade}
              disabled={submitting}
            />
            <datalist id="modalidade-suggestions">
              {MODALITY_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div>
            <Input
              label="Tipo de Jogo *"
              name="tipo_jogo"
              list="tipo-jogo-suggestions"
              required
              placeholder="Ex.: Cash Game, Sit & Go"
              value={formData.tipo_jogo}
              onChange={(event) =>
                handleFieldChange("tipo_jogo", event.target.value)
              }
              error={fieldErrors.tipo_jogo}
              disabled={submitting}
            />
            <datalist id="tipo-jogo-suggestions">
              {GAME_TYPE_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Blinds ou Buy-in *"
            name="blinds_ou_buyin"
            required
            placeholder="Ex.: 0,50/1,00 ou R$ 50"
            value={formData.blinds_ou_buyin}
            onChange={(event) =>
              handleFieldChange("blinds_ou_buyin", event.target.value)
            }
            error={fieldErrors.blinds_ou_buyin}
            disabled={submitting}
          />

          <Input
            label="Cucurucho (R$) *"
            name="cucurucho_valor"
            type="number"
            min="0"
            step="0.01"
            required
            inputClassName="money"
            value={formData.cucurucho_valor}
            onChange={(event) =>
              handleFieldChange("cucurucho_valor", event.target.value)
            }
            error={fieldErrors.cucurucho_valor}
            disabled={submitting}
          />

          <Input
            label="Rake (%) *"
            name="rake_percent"
            type="number"
            min="0"
            max="100"
            step="0.01"
            required
            inputClassName="money"
            value={formData.rake_percent}
            onChange={(event) =>
              handleFieldChange("rake_percent", event.target.value)
            }
            error={fieldErrors.rake_percent}
            disabled={submitting}
          />
        </div>

        <Textarea
          label="Observações de abertura (opcional)"
          name="observacoes_abertura"
          rows={2}
          placeholder="Ex.: Mesa aberta para sessão noturna com mínimo de 4 jogadores..."
          value={formData.observacoes_abertura}
          onChange={(event) =>
            handleFieldChange("observacoes_abertura", event.target.value)
          }
          error={fieldErrors.observacoes_abertura}
          disabled={submitting}
        />

        {/* Salvar configuração como modelo reutilizável */}
        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-zinc-200">
            <input
              type="checkbox"
              checked={formData.salvar_como_modelo}
              onChange={(event) => {
                const checked = event.target.checked;
                setFormData((prev) => ({
                  ...prev,
                  salvar_como_modelo: checked,
                  nome_modelo: checked ? prev.nome_modelo : "",
                }));
                if (fieldErrors.nome_modelo) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    nome_modelo: undefined,
                  }));
                }
              }}
              disabled={submitting}
              className="h-4 w-4 rounded border-zinc-700 accent-emerald-500"
            />
            <BookmarkPlus
              className="h-4 w-4 text-emerald-400"
              aria-hidden="true"
            />
            <span>Salvar configuração como modelo reutilizável</span>
          </label>

          {formData.salvar_como_modelo && (
            <Input
              label="Nome do Modelo *"
              name="nome_modelo"
              required
              placeholder="Ex.: Omaha 5 Cartas 1/2"
              value={formData.nome_modelo}
              onChange={(event) =>
                handleFieldChange("nome_modelo", event.target.value)
              }
              error={fieldErrors.nome_modelo}
              disabled={submitting}
            />
          )}
        </div>
      </form>
    </Modal>
  );
}
