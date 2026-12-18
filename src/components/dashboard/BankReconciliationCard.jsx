"use client";

import { useRef, useState } from "react";
import { CheckCircle2, History, Landmark, Scale } from "lucide-react";
import { saveBankReconciliationAction } from "@/actions/finance";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils/formatters";
import { parseLocaleNumber, round2 } from "@/lib/utils/numbers";

export function BankReconciliationCard({
  caixaTotalPix,
  reconciliations = [],
  onSuccess,
}) {
  const toast = useToast();
  const [saldoBanco, setSaldoBanco] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const saveLock = useRef(false);

  const latest = reconciliations[0] ?? null;
  const parsedInput = parseLocaleNumber(saldoBanco, { round: true });
  const hasInput = saldoBanco.trim() !== "" && !Number.isNaN(parsedInput);
  const liveDiff = hasInput ? round2(parsedInput - caixaTotalPix) : null;

  const displayDiff = liveDiff !== null ? liveDiff : latest ? Number(latest.diferenca) : null;
  const isMatched = displayDiff !== null && Math.abs(displayDiff) < 0.01;

  async function handleSubmit(event) {
    event.preventDefault();
    if (saveLock.current) return;

    if (!hasInput) {
      toast.error("Informe o saldo atual da conta Pix para conferir.");
      return;
    }

    saveLock.current = true;
    setSaving(true);

    try {
      const result = await saveBankReconciliationAction({
        saldo_banco_informado: parsedInput,
        observacoes,
      });

      if (!result?.ok) {
        toast.error(result?.error || "Não foi possível salvar a conferência.");
        return;
      }

      const diff = Number(result.data?.diferenca ?? 0);
      if (Math.abs(diff) < 0.01) {
        toast.success("Caixa batido! Banco e sistema conferem centavo a centavo.");
      } else {
        toast.info(
          `Conferência registrada com diferença de ${formatCurrency(diff)}.`
        );
      }

      setSaldoBanco("");
      setObservacoes("");
      onSuccess?.();
    } catch {
      toast.error("Erro inesperado ao registrar conciliação.");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Landmark className="h-5 w-5 text-sky-400" aria-hidden="true" />
            <div>
              <CardTitle>Conciliação Bancária (Saldo Real vs. Sistema)</CardTitle>
              <p className="text-xs text-zinc-400">
                Informe o saldo real da conta Pix do clube para detectar sobras ou
                quebras de caixa.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {displayDiff !== null && (
              <Badge variant={isMatched ? "success" : "warning"}>
                {isMatched
                  ? "Caixa Batido"
                  : `Diferença: ${formatCurrency(displayDiff)}`}
              </Badge>
            )}
            {reconciliations.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setHistoryOpen(true)}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Histórico ({reconciliations.length})</span>
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Caixa Total (Sistema)
              </p>
              <p className="money mt-1 text-lg font-bold text-emerald-400">
                {formatCurrency(caixaTotalPix)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Último Saldo no Banco
              </p>
              <p className="money mt-1 text-lg font-bold text-zinc-100">
                {latest
                  ? formatCurrency(latest.saldo_banco_informado)
                  : "Não conferido"}
              </p>
              {latest && (
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {formatDateTime(latest.created_at)} •{" "}
                  {latest.reconciledByName || "Gestor"}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                {hasInput ? "Diferença Simulada" : "Última Diferença"}
              </p>
              <p
                className={`money mt-1 text-lg font-bold ${
                  displayDiff === null
                    ? "text-zinc-500"
                    : isMatched
                      ? "text-emerald-400"
                      : displayDiff < 0
                        ? "text-rose-400"
                        : "text-amber-400"
                }`}
              >
                {displayDiff === null
                  ? "—"
                  : `${displayDiff > 0 ? "+" : ""}${formatCurrency(displayDiff)}`}
              </p>
              {displayDiff !== null && !isMatched && (
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {displayDiff > 0 ? "Sobra em conta" : "Falta em conta"}
                </p>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-4">
              <Input
                label="Saldo real no banco agora (R$)"
                type="text"
                inputMode="decimal"
                placeholder="Ex.: 1.450,00"
                inputClassName="money"
                value={saldoBanco}
                onChange={(e) => setSaldoBanco(e.target.value)}
                disabled={saving}
              />
            </div>

            <div className="sm:col-span-5">
              <Input
                label="Observação (opcional)"
                type="text"
                placeholder="Ex.: Conferência fechamento da noite"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                disabled={saving}
              />
            </div>

            <div className="sm:col-span-3">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={saving}
                className="w-full"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Registrar Conferência</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Modal
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Histórico de Conciliações Bancárias"
        description="Comparativos salvos entre o saldo real informado da conta Pix e o caixa calculado pelo sistema."
        size="lg"
        footer={
          <Button
            variant="secondary"
            size="md"
            onClick={() => setHistoryOpen(false)}
          >
            Fechar
          </Button>
        }
      >
        <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
          {reconciliations.map((item) => {
            const diff = Number(item.diferenca ?? 0);
            const matched = Math.abs(diff) < 0.01;

            return (
              <div
                key={item.id}
                className="space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scale className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    <span className="font-semibold text-zinc-200">
                      {formatDateTime(item.created_at)}
                    </span>
                    <span className="text-zinc-500">
                      • {item.reconciledByName || "Gestor"}
                    </span>
                  </div>
                  <Badge variant={matched ? "success" : "warning"}>
                    {matched
                      ? "Batido"
                      : `Dif.: ${diff > 0 ? "+" : ""}${formatCurrency(diff)}`}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-4 text-zinc-400">
                  <span>
                    Banco:{" "}
                    <strong className="money text-zinc-200">
                      {formatCurrency(item.saldo_banco_informado)}
                    </strong>
                  </span>
                  <span>
                    Sistema:{" "}
                    <strong className="money text-zinc-200">
                      {formatCurrency(item.caixa_calculado)}
                    </strong>
                  </span>
                </div>

                {item.observacoes && (
                  <p className="text-zinc-500">{item.observacoes}</p>
                )}
              </div>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
