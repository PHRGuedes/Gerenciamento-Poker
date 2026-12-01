"use client";

import { useState } from "react";
import { AlertCircle, BookmarkPlus } from "lucide-react";
import { createTemplateAction } from "@/actions/tables";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";

export function TemplateFormModal({ isOpen, onClose, defaults, onSuccess }) {
  const toast = useToast();

  const [formData, setFormData] = useState({
    nome_modelo: "",
    modalidade: "Texas Hold'em",
    tipo_jogo: "Cash Game",
    blinds_ou_buyin: "0,50/1,00",
    cucurucho_valor: String(Number(defaults?.cucurucho ?? 3)),
    rake_percent: String(Number(defaults?.rake ?? 5)),
    observacoes: "",
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (formError) {
      setFormError(null);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    try {
      const result = await createTemplateAction(formData);

      if (!result?.ok) {
        setFieldErrors(result?.fieldErrors ?? {});
        const message =
          result?.error || "Não foi possível salvar o modelo de mesa.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        `Modelo "${result.data.nome_modelo}" cadastrado com sucesso!`
      );
      onSuccess?.(result.data);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao criar modelo de mesa.";
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title="Novo Modelo de Mesa"
      description="Crie um preset reutilizável para abrir mesas recorrentes em 1 clique."
      size="md"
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
            form="template-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            <span>Salvar Modelo</span>
          </Button>
        </>
      }
    >
      <form id="template-form" onSubmit={handleSubmit} className="space-y-4">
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

        <Input
          label="Nome do Modelo *"
          name="nome_modelo"
          required
          placeholder="Ex.: Texas 1/2 Noturno"
          value={formData.nome_modelo}
          onChange={(event) => handleChange("nome_modelo", event.target.value)}
          error={fieldErrors.nome_modelo}
          disabled={submitting}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Modalidade *"
            name="modalidade"
            list="template-modalidade-suggestions"
            required
            placeholder="Ex.: Texas Hold'em"
            value={formData.modalidade}
            onChange={(event) => handleChange("modalidade", event.target.value)}
            error={fieldErrors.modalidade}
            disabled={submitting}
          />
          <datalist id="template-modalidade-suggestions">
            <option value="Texas Hold'em" />
            <option value="Omaha" />
            <option value="Omaha 5 Cartas" />
            <option value="Short Deck" />
          </datalist>

          <Input
            label="Tipo de Jogo *"
            name="tipo_jogo"
            list="template-tipo-suggestions"
            required
            placeholder="Ex.: Cash Game"
            value={formData.tipo_jogo}
            onChange={(event) => handleChange("tipo_jogo", event.target.value)}
            error={fieldErrors.tipo_jogo}
            disabled={submitting}
          />
          <datalist id="template-tipo-suggestions">
            <option value="Cash Game" />
            <option value="Sit & Go" />
            <option value="Torneio (MTT)" />
          </datalist>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Blinds / Buy-in *"
            name="blinds_ou_buyin"
            required
            placeholder="Ex.: 1,00/2,00"
            value={formData.blinds_ou_buyin}
            onChange={(event) =>
              handleChange("blinds_ou_buyin", event.target.value)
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
              handleChange("cucurucho_valor", event.target.value)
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
            onChange={(event) => handleChange("rake_percent", event.target.value)}
            error={fieldErrors.rake_percent}
            disabled={submitting}
          />
        </div>

        <Textarea
          label="Observações padrão (opcional)"
          name="observacoes"
          rows={2}
          placeholder="Notas padrão carregadas automaticamente ao abrir com este modelo..."
          value={formData.observacoes}
          onChange={(event) => handleChange("observacoes", event.target.value)}
          error={fieldErrors.observacoes}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}
