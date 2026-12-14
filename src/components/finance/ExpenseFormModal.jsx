"use client";

import { useRef, useState } from "react";
import { AlertCircle, Receipt } from "lucide-react";
import { createExpenseAction } from "@/actions/finance";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";

const CATEGORY_OPTIONS = [
  { value: "diamantes_suprema", label: "Diamantes Suprema" },
  { value: "taxa_liga", label: "Taxa de Liga" },
  { value: "rakeback_promocional", label: "Rakeback / Promocional" },
  { value: "outros", label: "Outros" },
];

export function ExpenseFormModal({ isOpen, onClose, defaultDate, onSuccess }) {
  const toast = useToast();

  const [formData, setFormData] = useState({
    descricao: "",
    categoria: "diamantes_suprema",
    valor: "",
    data_despesa: defaultDate,
    paga: false,
    observacoes: "",
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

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
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    try {
      const result = await createExpenseAction(formData);

      if (!result?.ok) {
        setFieldErrors(result?.fieldErrors ?? {});
        const message =
          result?.error || "Não foi possível registrar a despesa.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(`Despesa "${result.data.descricao}" registrada com sucesso.`);
      onSuccess?.(result.data);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao registrar despesa.";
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
      title="Nova Despesa / Taxa"
      description="Registre custos operacionais do clube que descontam apenas do Caixa Clube (Rake)."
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
            form="expense-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            <Receipt className="h-4 w-4" aria-hidden="true" />
            <span>Registrar Despesa</span>
          </Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={handleSubmit} className="space-y-4">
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
          label="Descrição *"
          name="descricao"
          required
          placeholder="Ex.: Compra de 5.000 diamantes Suprema"
          value={formData.descricao}
          onChange={(event) => handleChange("descricao", event.target.value)}
          error={fieldErrors.descricao}
          disabled={submitting}
        />

        <Select
          label="Categoria *"
          name="categoria"
          options={CATEGORY_OPTIONS}
          value={formData.categoria}
          onChange={(event) => handleChange("categoria", event.target.value)}
          error={fieldErrors.categoria}
          disabled={submitting}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Valor (R$) *"
            name="valor"
            type="number"
            min="0.01"
            step="0.01"
            required
            inputClassName="money font-semibold"
            placeholder="0.00"
            value={formData.valor}
            onChange={(event) => handleChange("valor", event.target.value)}
            error={fieldErrors.valor}
            disabled={submitting}
          />

          <Input
            label="Data da Despesa *"
            name="data_despesa"
            type="date"
            required
            value={formData.data_despesa}
            onChange={(event) =>
              handleChange("data_despesa", event.target.value)
            }
            error={fieldErrors.data_despesa}
            disabled={submitting}
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-3 text-xs text-zinc-200 transition hover:border-zinc-700">
          <input
            type="checkbox"
            checked={Boolean(formData.paga)}
            onChange={(event) => handleChange("paga", event.target.checked)}
            disabled={submitting}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-700 accent-emerald-500"
          />
          <span>
            <strong className="block text-zinc-100">
              Esta despesa já foi paga (já saiu do banco)
            </strong>
            <span className="mt-0.5 block text-[11px] text-zinc-400">
              Deixe desmarcado se ainda vai pagar depois: ela desconta apenas do
              Caixa Clube (Rake), sem reduzir o saldo atual em conta.
            </span>
          </span>
        </label>

        <Textarea
          label="Observações (opcional)"
          name="observacoes"
          rows={2}
          placeholder="Comprovante, referência da liga ou detalhes..."
          value={formData.observacoes}
          onChange={(event) => handleChange("observacoes", event.target.value)}
          error={fieldErrors.observacoes}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}
