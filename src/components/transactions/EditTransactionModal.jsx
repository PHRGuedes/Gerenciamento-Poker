"use client";

import { useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { editTransactionAction } from "@/actions/transactions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { PlayerSearchCombobox } from "@/components/ui/PlayerSearchCombobox";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";

const TYPE_OPTIONS = [
  { value: "buyin_pix", label: "Buy-in Pix (Pago)" },
  { value: "buyin_fiado", label: "Buy-in Fiado / Parcial" },
  { value: "cashout", label: "Saque / Remoção de Fichas" },
  { value: "pagamento_fiado", label: "Quitação de Fiado (Pix)" },
];

export function EditTransactionModal({
  isOpen,
  transaction,
  players,
  onClose,
  onSuccess,
}) {
  const toast = useToast();
  const [playerId, setPlayerId] = useState(transaction?.player_id ?? "");
  const [tipo, setTipo] = useState(transaction?.tipo ?? "buyin_pix");
  const [valor, setValor] = useState(
    transaction?.valor != null ? String(transaction.valor) : ""
  );
  const [valorPago, setValorPago] = useState(
    transaction?.valor_pago_inicial != null &&
      Number(transaction.valor_pago_inicial) > 0
      ? String(transaction.valor_pago_inicial)
      : ""
  );
  const [gerarSaquePix, setGerarSaquePix] = useState(
    transaction?.gerar_saque_pix ?? true
  );
  const [abaterFiado, setAbaterFiado] = useState(
    transaction?.abater_fiado ?? true
  );
  const [observacoes, setObservacoes] = useState(
    transaction?.observacoes ?? ""
  );
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  if (!transaction) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);

    if (!playerId) {
      setFormError("Selecione um jogador.");
      return;
    }

    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);

    try {
      const result = await editTransactionAction({
        transaction_id: transaction.id,
        player_id: playerId,
        tipo,
        valor,
        valor_pago: tipo === "buyin_fiado" ? valorPago || 0 : 0,
        gerar_saque_pix: tipo === "cashout" ? gerarSaquePix : true,
        abater_fiado: tipo === "cashout" ? abaterFiado : true,
        observacoes,
      });

      if (!result?.ok) {
        const message = result?.error || "Não foi possível editar o lançamento.";
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success("Lançamento atualizado e saldo do jogador recalculado.");
      onSuccess?.();
      onClose?.();
    } catch {
      const message = "Erro inesperado ao editar lançamento.";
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
      title="Editar Lançamento"
      description="Altere os dados do lançamento. O saldo e os cards do jogador serão recalculados automaticamente."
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
            form="edit-transaction-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            Salvar Alterações
          </Button>
        </>
      }
    >
      <form
        id="edit-transaction-form"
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

        <PlayerSearchCombobox
          label="Jogador"
          required
          players={players}
          value={playerId}
          disabled={submitting}
          onChange={setPlayerId}
        />

        <Select
          label="Tipo de Operação *"
          name="tipo"
          options={TYPE_OPTIONS}
          value={tipo}
          onChange={(event) => setTipo(event.target.value)}
          disabled={submitting}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={tipo === "buyin_fiado" ? "" : "sm:col-span-2"}>
            <Input
              label="Valor Total (R$) *"
              name="valor"
              type="number"
              min="0.01"
              step="0.01"
              required
              inputClassName="money text-base font-semibold"
              value={valor}
              onChange={(event) => setValor(event.target.value)}
              disabled={submitting}
            />
          </div>

          {tipo === "buyin_fiado" && (
            <Input
              label="Valor Já Pago via Pix (R$)"
              name="valor_pago"
              type="number"
              min="0"
              step="0.01"
              inputClassName="money text-base font-semibold"
              placeholder="0.00"
              value={valorPago}
              onChange={(event) => setValorPago(event.target.value)}
              disabled={submitting}
            />
          )}
        </div>

        {tipo === "cashout" && (
          <div className="space-y-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-3 text-xs font-medium text-zinc-200">
              <input
                type="checkbox"
                checked={gerarSaquePix}
                onChange={(event) => setGerarSaquePix(event.target.checked)}
                disabled={submitting}
                className="h-4 w-4 rounded border-zinc-700 accent-emerald-500"
              />
              <span>
                Gerar Saque Pix com a sobra (desmarque para apenas remover fichas
                e manter como crédito)
              </span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-3 text-xs font-medium text-zinc-200">
              <input
                type="checkbox"
                checked={abaterFiado}
                onChange={(event) => setAbaterFiado(event.target.checked)}
                disabled={submitting}
                className="h-4 w-4 rounded border-zinc-700 accent-emerald-500"
              />
              <span>
                Abater dívida de fiado automaticamente (desmarque para manter o
                fiado do jogador em aberto)
              </span>
            </label>
          </div>
        )}

        <Textarea
          label="Observações (opcional)"
          name="observacoes"
          rows={2}
          value={observacoes}
          onChange={(event) => setObservacoes(event.target.value)}
          disabled={submitting}
        />
      </form>
    </Modal>
  );
}
