"use client";

import { useRef, useState } from "react";
import { AlertCircle, HandCoins } from "lucide-react";
import { createWithdrawalAction } from "@/actions/finance";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";

export function WithdrawalFormModal({
  isOpen,
  onClose,
  managers,
  defaultDate,
  onSuccess,
}) {
  const toast = useToast();

  const [formData, setFormData] = useState({
    partner_id: managers[0]?.id ?? "",
    nome_socio: managers[0]
      ? `${managers[0].nome}${managers[0].nick ? ` (${managers[0].nick})` : ""}`
      : "",
    tipo_retirada: "socio",
    valor: "",
    data_retirada: defaultDate,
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

  function handlePartnerSelect(partnerId) {
    const selected = managers.find((m) => m.id === partnerId);
    setFormData((prev) => ({
      ...prev,
      partner_id: partnerId,
      nome_socio: selected
        ? `${selected.nome}${selected.nick ? ` (${selected.nick})` : ""}`
        : "",
    }));
    if (fieldErrors.nome_socio) {
      setFieldErrors((prev) => ({ ...prev, nome_socio: undefined }));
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
      const result = await createWithdrawalAction(formData);

      if (!result?.ok) {
        setFieldErrors(result?.fieldErrors ?? {});
        const message =
          result?.error || "Não foi possível registrar a retirada.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        `Retirada de "${result.data.nome_socio}" registrada com sucesso.`
      );
      onSuccess?.(result.data);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao registrar retirada.";
      setFormError(message);
      toast.error(message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const managerOptions = [
    ...managers.map((m) => ({
      value: m.id,
      label: `${m.nome}${m.nick ? ` (${m.nick})` : ""}`,
    })),
    { value: "", label: "Outro sócio / informar manualmente" },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title="Registrar Retirada de Sócio"
      description="Registre uma retirada ou adiantamento de lucro para controle individual dos sócios."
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
            form="withdrawal-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            <HandCoins className="h-4 w-4" aria-hidden="true" />
            <span>Registrar Retirada</span>
          </Button>
        </>
      }
    >
      <form id="withdrawal-form" onSubmit={handleSubmit} className="space-y-4">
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

        <Select
          label="Tipo de Retirada *"
          name="tipo_retirada"
          options={[
            { value: "socio", label: "Retirada de Sócio" },
            { value: "rake", label: "Saque de Rake" },
          ]}
          value={formData.tipo_retirada}
          onChange={(event) => handleChange("tipo_retirada", event.target.value)}
          disabled={submitting}
        />

        <Select
          label="Gestor / Sócio cadastrado"
          name="partner_id"
          options={managerOptions}
          value={formData.partner_id}
          onChange={(event) => handlePartnerSelect(event.target.value)}
          disabled={submitting}
        />

        <Input
          label="Nome do Sócio (exibido no histórico) *"
          name="nome_socio"
          required
          placeholder="Ex.: Pedro Henrique (beiyashii)"
          value={formData.nome_socio}
          onChange={(event) => handleChange("nome_socio", event.target.value)}
          error={fieldErrors.nome_socio}
          disabled={submitting}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Valor da Retirada (R$) *"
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
            label="Data da Retirada *"
            name="data_retirada"
            type="date"
            required
            value={formData.data_retirada}
            onChange={(event) =>
              handleChange("data_retirada", event.target.value)
            }
            error={fieldErrors.data_retirada}
            disabled={submitting}
          />
        </div>

        <Textarea
          label="Observações (opcional)"
          name="observacoes"
          rows={2}
          placeholder="Ex.: Transferência Pix de fechamento semanal..."
          value={formData.observacoes}
          onChange={(event) => handleChange("observacoes", event.target.value)}
          error={fieldErrors.observacoes}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}
