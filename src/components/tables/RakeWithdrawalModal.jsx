"use client";

import { useRef, useState } from "react";
import { AlertCircle, Banknote } from "lucide-react";
import { createWithdrawalAction } from "@/actions/finance";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/utils/formatters";

export function RakeWithdrawalModal({
  isOpen,
  onClose,
  managers,
  defaultDate,
  rakeTotal,
  rakeSacado,
  rakeDisponivel,
  onSuccess,
}) {
  const toast = useToast();

  const [formData, setFormData] = useState({
    partner_id: managers[0]?.id ?? "",
    nome_socio: managers[0]
      ? `${managers[0].nome}${managers[0].nick ? ` (${managers[0].nick})` : ""}`
      : "",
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
      const result = await createWithdrawalAction({
        ...formData,
        tipo_retirada: "rake",
      });

      if (!result?.ok) {
        setFieldErrors(result?.fieldErrors ?? {});
        const message =
          result?.error || "Não foi possível registrar o saque de rake.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        `Saque de Rake (${formatCurrency(result.data.valor)}) registrado para ${result.data.nome_socio}.`
      );
      onSuccess?.(result.data);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao registrar saque de rake.";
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
    { value: "", label: "Outro responsável / informar manualmente" },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title="Sacar Rake"
      description="Registre a retirada de rake apurado. O lançamento fica identificado como Saque de Rake no histórico e no Financeiro."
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
            form="rake-withdrawal-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            <Banknote className="h-4 w-4" aria-hidden="true" />
            <span>Confirmar Saque de Rake</span>
          </Button>
        </>
      }
    >
      <form
        id="rake-withdrawal-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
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

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-emerald-500/25 bg-zinc-950 p-3 text-xs">
          <div>
            <p className="text-zinc-500">Rake Total</p>
            <p className="money mt-0.5 font-semibold text-zinc-200">
              {formatCurrency(rakeTotal)}
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Já Sacado</p>
            <p className="money mt-0.5 font-semibold text-amber-400">
              {formatCurrency(rakeSacado)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-zinc-500">Disponível</p>
            <p
              className={`money mt-0.5 font-bold ${
                rakeDisponivel > 0 ? "text-emerald-400" : "text-zinc-300"
              }`}
            >
              {formatCurrency(rakeDisponivel)}
            </p>
          </div>
        </div>

        <Select
          label="Gestor / Sócio que sacou"
          name="partner_id"
          options={managerOptions}
          value={formData.partner_id}
          onChange={(event) => handlePartnerSelect(event.target.value)}
          disabled={submitting}
        />

        <Input
          label="Responsável (exibido no histórico) *"
          name="nome_socio"
          required
          placeholder="Ex.: Pedro Henrique (beiyashii)"
          value={formData.nome_socio}
          onChange={(event) => handleChange("nome_socio", event.target.value)}
          error={fieldErrors.nome_socio}
          disabled={submitting}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-end gap-2">
              <Input
                label="Valor do Saque (R$) *"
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
            </div>
            {rakeDisponivel > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleChange("valor", String(rakeDisponivel.toFixed(2)))
                }
                disabled={submitting}
                className="mt-1.5 cursor-pointer text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                Usar disponível ({formatCurrency(rakeDisponivel)})
              </button>
            )}
          </div>

          <Input
            label="Data do Saque *"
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
          placeholder="Ex.: Saque de rake referente às mesas da semana..."
          value={formData.observacoes}
          onChange={(event) => handleChange("observacoes", event.target.value)}
          error={fieldErrors.observacoes}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}
