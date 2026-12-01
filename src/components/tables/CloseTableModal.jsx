"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { closeTableAction } from "@/actions/tables";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import {
  formatCurrency,
  formatDateTime,
  formatDuration,
} from "@/lib/utils/formatters";

export function CloseTableModal({ isOpen, onClose, table, onSuccess }) {
  const toast = useToast();
  const [rakeGerado, setRakeGerado] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (!table) {
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);

    const text = String(rakeGerado).trim().replace(",", ".");
    const parsedRake = text === "" ? NaN : Number(text);

    if (Number.isNaN(parsedRake) || parsedRake < 0) {
      setFormError(
        "Informe o rake gerado na mesa (valor numérico maior ou igual a zero)."
      );
      return;
    }

    setSubmitting(true);

    try {
      const result = await closeTableAction({
        tableId: table.id,
        rake_gerado: parsedRake,
        observacoes_fechamento: observacoes,
      });

      if (!result?.ok) {
        const message =
          result?.error || "Não foi possível encerrar a mesa. Tente novamente.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(
        `Mesa "${table.nome_mesa}" encerrada! Rake apurado: ${formatCurrency(
          parsedRake
        )}.`
      );
      onSuccess?.(result.data);
      onClose?.();
    } catch {
      const message = "Erro inesperado ao encerrar a mesa.";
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
      title={`Fechar Mesa — ${table.nome_mesa}`}
      description="Informe manualmente o rake total apurado na Suprema ao encerrar esta sessão."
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
            form="close-table-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Encerrar Mesa e Registrar Rake</span>
          </Button>
        </>
      }
    >
      <form id="close-table-form" onSubmit={handleSubmit} className="space-y-4">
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

        {/* Resumo da mesa em andamento */}
        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/75 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-zinc-100">
                {table.modalidade} • {table.tipo_jogo}
              </p>
              <p className="mt-0.5 text-zinc-400">
                Blinds / Buy-in: {table.blinds_ou_buyin}
              </p>
            </div>
            <Badge variant="warning">Mesa Aberta</Badge>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-zinc-800 pt-3 sm:grid-cols-3">
            <div>
              <p className="text-zinc-500">Cucurucho / Rake</p>
              <p className="money mt-0.5 font-semibold text-zinc-200">
                {formatCurrency(table.cucurucho_valor)} ({table.rake_percent}%)
              </p>
            </div>

            <div>
              <p className="text-zinc-500">Aberta em</p>
              <p className="mt-0.5 font-medium text-zinc-300">
                {formatDateTime(table.opened_at)}
              </p>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="text-zinc-500">Duração até agora</p>
              <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-amber-400">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatDuration(table.opened_at, new Date())}</span>
              </p>
            </div>
          </div>
        </div>

        <Input
          label="Rake gerado na mesa (R$) *"
          name="rake_gerado"
          type="number"
          min="0"
          step="0.01"
          required
          autoFocus
          inputClassName="money text-lg font-bold text-emerald-400"
          placeholder="0.00"
          value={rakeGerado}
          onChange={(event) => {
            setRakeGerado(event.target.value);
            setFormError(null);
          }}
          hint="Digite o valor bruto de rake exibido no fechamento da mesa na Suprema."
          disabled={submitting}
        />

        <Textarea
          label="Observações de fechamento (opcional)"
          name="observacoes_fechamento"
          rows={3}
          placeholder="Ex.: Sessão encerrada sem intercorrências, pico de 7 jogadores..."
          value={observacoes}
          onChange={(event) => setObservacoes(event.target.value)}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}
