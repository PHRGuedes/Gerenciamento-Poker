"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  CreditCard,
} from "lucide-react";
import {
  registerCashoutOrPaymentAction,
  sendChipsAction,
} from "@/actions/transactions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils/formatters";

const TABS = [
  { key: "enviar_fichas", label: "Enviar Fichas", icon: Coins },
  { key: "cashout", label: "Saque / Cash-out", icon: ArrowUpRight },
  { key: "pagamento_fiado", label: "Quitar Fiado", icon: ArrowDownLeft },
];

function parseAmountInput(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return 0;
  let normalized = text.replace(/\s+/g, "");
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }
  const num = Number(normalized);
  return Number.isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

export function NewTransactionModal({
  isOpen,
  onClose,
  initialTab = "enviar_fichas",
  players,
  pendingEntries,
  onSuccess,
}) {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [playerId, setPlayerId] = useState("");
  const [valor, setValor] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [pago, setPago] = useState(true);
  const [forcarLimite, setForcarLimite] = useState(false);
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === playerId) ?? null,
    [players, playerId]
  );

  const playerPendingEntries = useMemo(() => {
    if (!playerId) return [];
    return pendingEntries
      .filter(
        (entry) =>
          entry.player_id === playerId && entry.status_pagamento === "pendente"
      )
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }, [pendingEntries, playerId]);

  const numericValor = parseAmountInput(valor);
  const saldoAtual = Number(selectedPlayer?.saldo_atual ?? 0);
  const limiteFiado = Number(selectedPlayer?.limite_fiado ?? 0);
  const dividaAtual = Math.max(0, -saldoAtual);

  // Checa se Enviar Fichas (Não Pago) ultrapassa o limite de fiado do jogador
  const exceedsCreditLimit =
    activeTab === "enviar_fichas" &&
    Boolean(selectedPlayer) &&
    !pago &&
    numericValor > 0 &&
    saldoAtual - numericValor < -limiteFiado;

  // Prévia em tempo real para Saque / Cash-out
  const cashoutPreview = useMemo(() => {
    const bruto = Math.max(0, numericValor);
    const desconto = Math.min(bruto, dividaAtual);
    const pixLiquido = Math.max(0, Math.round((bruto - desconto) * 100) / 100);
    return { bruto, desconto, pixLiquido };
  }, [numericValor, dividaAtual]);

  function handleTabSwitch(tabKey) {
    setActiveTab(tabKey);
    setFormError(null);
    setForcarLimite(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);

    if (!playerId) {
      setFormError("Selecione um jogador para continuar.");
      return;
    }

    if (numericValor <= 0) {
      setFormError("Informe um valor maior que zero.");
      return;
    }

    if (exceedsCreditLimit && !forcarLimite) {
      setFormError(
        "O valor ultrapassa o limite de fiado. Marque a autorização do gestor para prosseguir."
      );
      return;
    }

    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);

    try {
      let result;

      if (activeTab === "enviar_fichas") {
        result = await sendChipsAction({
          player_id: playerId,
          valor: numericValor,
          pago,
          observacoes,
          forcar_limite: forcarLimite,
        });
      } else {
        result = await registerCashoutOrPaymentAction({
          player_id: playerId,
          tipo: activeTab,
          valor: numericValor,
          observacoes,
        });
      }

      if (!result?.ok) {
        const message =
          result?.error || "Não foi possível registrar a movimentação.";
        setFormError(message);
        toast.error(message);
        return;
      }

      if (activeTab === "enviar_fichas") {
        toast.success(
          pago
            ? `Envio de ${formatCurrency(numericValor)} para ${selectedPlayer?.nick} registrado como PAGO (Pix).`
            : `Envio de ${formatCurrency(numericValor)} para ${selectedPlayer?.nick} registrado como NÃO PAGO.`
        );
      } else if (activeTab === "cashout") {
        toast.success(
          cashoutPreview.pixLiquido > 0
            ? `Saque registrado! Pix líquido pendente: ${formatCurrency(cashoutPreview.pixLiquido)}.`
            : `Saque de ${formatCurrency(numericValor)} registrado e abatido integralmente das entradas não pagas.`
        );
      } else {
        toast.success(
          `Quitação de ${formatCurrency(numericValor)} registrada para ${selectedPlayer?.nick}.`
        );
      }

      onSuccess?.();
      onClose?.();
    } catch {
      const message = "Erro inesperado ao salvar movimentação.";
      setFormError(message);
      toast.error(message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const playerOptions = players.map((p) => {
    const saldo = Number(p.saldo_atual ?? 0);
    const suffix =
      saldo < 0 ? ` — Deve ${formatCurrency(Math.abs(saldo))}` : "";
    return {
      value: p.id,
      label: `${p.nick} (${p.nome} • ID ${p.id_suprema})${suffix}`,
    };
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title="Nova Movimentação de Caixa"
      description="Registre envios de fichas, saques (com desconto automático) ou quitação avulsa."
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
            form="new-transaction-form"
            variant="primary"
            size="md"
            loading={submitting}
          >
            {activeTab === "enviar_fichas"
              ? pago
                ? "Registrar Fichas (Pago)"
                : "Registrar Fichas (Não Pago)"
              : activeTab === "cashout"
                ? "Confirmar Saque / Cash-out"
                : "Registrar Quitação Pix"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* 3 Abas de operação */}
        <div
          role="tablist"
          aria-label="Tipo de movimentação"
          className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 sm:grid-cols-3"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;

            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={submitting}
                onClick={() => handleTabSwitch(tab.key)}
                className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-500 text-zinc-950 shadow-sm"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <form
          id="new-transaction-form"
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

          <Select
            label="Jogador *"
            name="player_id"
            required
            placeholder="Selecione um jogador ativo..."
            options={playerOptions}
            value={playerId}
            onChange={(event) => {
              setPlayerId(event.target.value);
              setForcarLimite(false);
              setFormError(null);
            }}
            disabled={submitting}
          />

          {/* Resumo rápido do jogador selecionado */}
          {selectedPlayer && (
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-zinc-500">Saldo Atual</p>
                <p
                  className={`money mt-0.5 text-sm font-bold ${
                    saldoAtual < 0
                      ? "text-rose-400"
                      : saldoAtual > 0
                        ? "text-emerald-400"
                        : "text-zinc-200"
                  }`}
                >
                  {formatCurrency(saldoAtual)}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Limite de Fiado</p>
                <p className="money mt-0.5 text-sm font-semibold text-zinc-200">
                  {formatCurrency(limiteFiado)}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-zinc-500">Entradas Não Pagas</p>
                <p
                  className={`money mt-0.5 text-sm font-semibold ${
                    playerPendingEntries.length > 0
                      ? "text-rose-400"
                      : "text-emerald-400"
                  }`}
                >
                  {playerPendingEntries.length} card(s) (
                  {formatCurrency(dividaAtual)})
                </p>
              </div>
            </div>
          )}

          {/* ABA 1: Controle explícito Pago / Não Pago */}
          {activeTab === "enviar_fichas" && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-zinc-300">
                Esta entrada já foi paga via Pix? *
              </legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setPago(true);
                    setForcarLimite(false);
                    setFormError(null);
                  }}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                    pago
                      ? "border-emerald-500 bg-emerald-500/10 text-zinc-100 ring-1 ring-emerald-500/30"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <CheckCircle2
                    className={`h-5 w-5 shrink-0 ${
                      pago ? "text-emerald-400" : "text-zinc-600"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold">Sim — Pago (Pix)</p>
                    <p className="text-xs text-zinc-400">
                      Caiu no Pix agora. Não gera dívida.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setPago(false);
                    setFormError(null);
                  }}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                    !pago
                      ? "border-rose-500 bg-rose-500/10 text-zinc-100 ring-1 ring-rose-500/30"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <CreditCard
                    className={`h-5 w-5 shrink-0 ${
                      !pago ? "text-rose-400" : "text-zinc-600"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold">
                      Não — Pendente / Descontar depois
                    </p>
                    <p className="text-xs text-zinc-400">
                      Cria card NÃO PAGO e abate no saque.
                    </p>
                  </div>
                </button>
              </div>
            </fieldset>
          )}

          {/* ABA 2: Lista de cards NÃO PAGOS do jogador no Saque / Cash-out */}
          {activeTab === "cashout" && selectedPlayer && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Entradas marcadas como NÃO PAGAS deste jogador
                </p>
                {playerPendingEntries.length === 0 ? (
                  <Badge variant="success">
                    Nenhuma entrada pendente — saque integral
                  </Badge>
                ) : (
                  <Badge variant="danger">
                    {playerPendingEntries.length} card(s) a descontar
                  </Badge>
                )}
              </div>

              {playerPendingEntries.length > 0 && (
                <div className="max-h-40 divide-y divide-zinc-800/80 overflow-y-auto rounded-xl border border-rose-500/30 bg-rose-500/5">
                  {playerPendingEntries.map((entry) => {
                    const restante = Math.max(
                      0,
                      Number(entry.valor ?? 0) -
                        Number(entry.valor_pago_ou_abatido ?? 0)
                    );

                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-zinc-200">
                            Envio em {formatDateTime(entry.created_at)}
                          </p>
                          {entry.observacoes && (
                            <p className="text-zinc-400">{entry.observacoes}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <Badge variant="danger">NÃO PAGO</Badge>
                          <p className="money mt-1 font-bold text-rose-400">
                            {formatCurrency(restante)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-end gap-2">
              <Input
                label={
                  activeTab === "enviar_fichas"
                    ? "Valor das fichas enviadas (R$) *"
                    : activeTab === "cashout"
                      ? "Valor das fichas recolhidas (R$) *"
                      : "Valor pago via Pix (R$) *"
                }
                name="valor"
                type="number"
                min="0.01"
                step="0.01"
                required
                inputClassName="money text-base font-semibold"
                placeholder="0.00"
                value={valor}
                onChange={(event) => {
                  setValor(event.target.value);
                  setFormError(null);
                }}
                disabled={submitting}
              />

              {activeTab === "pagamento_fiado" && dividaAtual > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => setValor(String(dividaAtual.toFixed(2)))}
                  className="h-11 shrink-0"
                >
                  Quitar {formatCurrency(dividaAtual)}
                </Button>
              )}
            </div>
          </div>

          {/* Aviso âmbar + override do gestor quando excede limite de fiado */}
          {exceedsCreditLimit && (
            <div className="space-y-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-xs text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold text-amber-300">
                    Este envio excede o limite de fiado de {selectedPlayer.nick}
                  </p>
                  <p className="text-amber-200/80">
                    Limite configurado: {formatCurrency(limiteFiado)} • Novo
                    saldo projetado:{" "}
                    <strong className="money">
                      {formatCurrency(saldoAtual - numericValor)}
                    </strong>
                    .
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-amber-400/30 bg-zinc-950/60 px-3 py-2.5 text-xs font-semibold text-amber-300">
                <input
                  type="checkbox"
                  checked={forcarLimite}
                  onChange={(event) => {
                    setForcarLimite(event.target.checked);
                    setFormError(null);
                  }}
                  className="h-4 w-4 rounded border-amber-400/50 accent-amber-400"
                />
                <span>
                  Autorizar envio acima do limite de crédito (Gestor)
                </span>
              </label>
            </div>
          )}

          {/* Prévia em tempo real do cálculo de Saque / Cash-out */}
          {activeTab === "cashout" && selectedPlayer && numericValor > 0 && (
            <div className="rounded-xl border border-emerald-500/30 bg-zinc-950 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Prévia automática do Saque
              </p>

              <div className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Fichas recolhidas:</span>
                  <span className="money font-semibold text-zinc-100">
                    {formatCurrency(cashoutPreview.bruto)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">
                    Desconto de entradas não pagas:
                  </span>
                  <span
                    className={`money font-semibold ${
                      cashoutPreview.desconto > 0
                        ? "text-rose-400"
                        : "text-zinc-400"
                    }`}
                  >
                    {cashoutPreview.desconto > 0
                      ? `- ${formatCurrency(cashoutPreview.desconto)}`
                      : formatCurrency(0)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-2">
                  <span className="font-semibold text-zinc-200">
                    Pix líquido a transferir:
                  </span>
                  <span
                    className={`money text-lg font-bold ${
                      cashoutPreview.pixLiquido > 0
                        ? "text-amber-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {formatCurrency(cashoutPreview.pixLiquido)}
                  </span>
                </div>
              </div>
            </div>
          )}

          <Textarea
            label="Observações (opcional)"
            name="observacoes"
            rows={2}
            placeholder={
              activeTab === "enviar_fichas"
                ? "Ex.: Rebuy mesa Texas 0,50/1"
                : activeTab === "cashout"
                  ? "Ex.: Saque fim de sessão"
                  : "Ex.: Pix recebido no Nubank"
            }
            value={observacoes}
            onChange={(event) => setObservacoes(event.target.value)}
            disabled={submitting}
          />
        </form>
      </div>
    </Modal>
  );
}
