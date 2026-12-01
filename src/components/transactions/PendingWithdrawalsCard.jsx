"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Send } from "lucide-react";
import { confirmWithdrawalAction } from "@/actions/transactions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils/formatters";

export function PendingWithdrawalsCard({ withdrawals, onActionSuccess }) {
  const toast = useToast();
  const [confirmingTx, setConfirmingTx] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  const totalPendingPix = withdrawals.reduce(
    (sum, item) => sum + Number(item.valor_saque_pix ?? 0),
    0
  );

  async function handleConfirmPixPaid() {
    if (!confirmingTx || submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);

    try {
      const result = await confirmWithdrawalAction(confirmingTx.id);

      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível confirmar o saque Pix."
        );
        return;
      }

      toast.success(
        `Saque Pix de ${formatCurrency(
          confirmingTx.valor_saque_pix
        )} para ${confirmingTx.player?.nick || "jogador"} confirmado como PAGO.`
      );
      setConfirmingTx(null);
      onActionSuccess?.();
    } catch {
      toast.error("Erro inesperado ao confirmar saque Pix.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  if (withdrawals.length === 0) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 px-5 py-3.5 text-sm">
        <div className="flex items-center gap-2.5 text-emerald-400">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="font-medium">
            Fila de Saques Pix zerada — nenhum pagamento pendente no momento.
          </span>
        </div>
        <Badge variant="success">Em dia</Badge>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-amber-400/40 bg-zinc-900 p-5 shadow-lg shadow-amber-400/5">
      <div className="flex flex-col gap-2 border-b border-zinc-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-400 ring-1 ring-amber-400/30">
            <Send className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-zinc-100">
                Saques Pendentes de Pix
              </h2>
              <Badge variant="warning">{withdrawals.length} pendente(s)</Badge>
            </div>
            <p className="text-xs text-zinc-400">
              Transfira o valor líquido ao jogador e confirme abaixo para baixar
              da fila.
            </p>
          </div>
        </div>

        <div className="sm:text-right">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Total líquido a transferir
          </p>
          <p className="money text-xl font-bold text-amber-400">
            {formatCurrency(totalPendingPix)}
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {withdrawals.map((tx) => {
          const valorBruto = Number(tx.valor ?? 0);
          const descontado = Number(tx.valor_abatido_fiado ?? 0);
          const liquidoPix = Number(tx.valor_saque_pix ?? 0);

          return (
            <div
              key={tx.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/75 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-zinc-100">
                    {tx.player?.nick || "Jogador"}
                  </p>
                  <p className="truncate text-xs text-zinc-400">
                    {tx.player?.nome || "—"} •{" "}
                    <span className="font-mono text-zinc-500">
                      ID {tx.player?.id_suprema || "—"}
                    </span>
                  </p>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1 text-xs text-zinc-500">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{formatDateTime(tx.created_at)}</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-3 text-xs">
                <div>
                  <p className="text-zinc-500">Recolhido</p>
                  <p className="money mt-0.5 font-semibold text-zinc-200">
                    {formatCurrency(valorBruto)}
                  </p>
                </div>

                <div>
                  <p className="text-zinc-500">Descontado</p>
                  <p
                    className={`money mt-0.5 font-semibold ${
                      descontado > 0 ? "text-rose-400" : "text-zinc-500"
                    }`}
                  >
                    {descontado > 0 ? `- ${formatCurrency(descontado)}` : "R$ 0,00"}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-zinc-500">Pix Líquido</p>
                  <p className="money mt-0.5 text-sm font-bold text-amber-400">
                    {formatCurrency(liquidoPix)}
                  </p>
                </div>
              </div>

              {tx.observacoes && (
                <p className="text-xs text-zinc-400">{tx.observacoes}</p>
              )}

              <Button
                variant="primary"
                size="sm"
                onClick={() => setConfirmingTx(tx)}
                className="w-full"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Confirmar Pix Pago — {formatCurrency(liquidoPix)}</span>
              </Button>
            </div>
          );
        })}
      </div>

      {/* Modal de confirmação dupla de saque Pix */}
      <Modal
        isOpen={Boolean(confirmingTx)}
        onClose={submitting ? undefined : () => setConfirmingTx(null)}
        title="Confirmar pagamento de Saque Pix"
        description="Confirme somente após concluir a transferência Pix para o jogador."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={submitting}
              onClick={() => setConfirmingTx(null)}
            >
              Voltar
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={submitting}
              onClick={handleConfirmPixPaid}
            >
              Sim, Pix já foi transferido
            </Button>
          </>
        }
      >
        {confirmingTx && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-xs text-amber-300">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                aria-hidden="true"
              />
              <span>
                Esta confirmação grava seu usuário e o horário exato no
                livro-razão imutável do clube.
              </span>
            </div>

            <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Jogador:</span>
                <span className="font-semibold text-zinc-100">
                  {confirmingTx.player?.nick} ({confirmingTx.player?.nome})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Fichas recolhidas:</span>
                <span className="money text-zinc-200">
                  {formatCurrency(confirmingTx.valor)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Desconto de não pagos:</span>
                <span className="money text-rose-400">
                  {formatCurrency(confirmingTx.valor_abatido_fiado)}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-t border-zinc-800 pt-2">
                <span className="font-medium text-zinc-300">
                  Pix líquido transferido:
                </span>
                <span className="money text-base font-bold text-emerald-400">
                  {formatCurrency(confirmingTx.valor_saque_pix)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
