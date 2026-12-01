"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Coins,
  CreditCard,
  Scissors,
  Wallet,
} from "lucide-react";
import {
  registerCashoutOrPaymentAction,
  sendChipsAction,
} from "@/actions/transactions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { PlayerSearchCombobox } from "@/components/ui/PlayerSearchCombobox";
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
  const [paymentMode, setPaymentMode] = useState("pago"); // 'pago' | 'parcial' | 'fiado'
  const [valorPagoParcial, setValorPagoParcial] = useState("");
  const [gerarSaquePix, setGerarSaquePix] = useState(true);
  const [observacoes, setObservacoes] = useState("");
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
  const numericValorPago =
    paymentMode === "pago"
      ? numericValor
      : paymentMode === "parcial"
        ? parseAmountInput(valorPagoParcial)
        : 0;
  const fiadoRestante = Math.max(
    0,
    Math.round((numericValor - numericValorPago) * 100) / 100
  );

  const saldoAtual = Number(selectedPlayer?.saldo_atual ?? 0);
  const limiteFiado = Number(selectedPlayer?.limite_fiado ?? 0);
  const dividaAtual = Math.max(0, -saldoAtual);

  const exceedsCreditLimit =
    activeTab === "enviar_fichas" &&
    Boolean(selectedPlayer) &&
    paymentMode !== "pago" &&
    fiadoRestante > 0 &&
    saldoAtual - fiadoRestante < -limiteFiado;

  const cashoutPreview = useMemo(() => {
    const bruto = Math.max(0, numericValor);
    const desconto = Math.min(bruto, dividaAtual);
    const sobra = Math.max(0, Math.round((bruto - desconto) * 100) / 100);
    const pixLiquido = gerarSaquePix ? sobra : 0;
    const creditoMantido = gerarSaquePix ? 0 : sobra;
    return { bruto, desconto, pixLiquido, creditoMantido };
  }, [numericValor, dividaAtual, gerarSaquePix]);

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

    if (activeTab === "enviar_fichas" && paymentMode === "parcial") {
      if (numericValorPago <= 0 || numericValorPago >= numericValor) {
        setFormError(
          "No pagamento parcial, o valor já pago deve ser maior que zero e menor que o total das fichas."
        );
        return;
      }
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
          pago: paymentMode === "pago",
          valor_pago: paymentMode === "parcial" ? numericValorPago : 0,
          observacoes,
          forcar_limite: forcarLimite,
        });
      } else {
        result = await registerCashoutOrPaymentAction({
          player_id: playerId,
          tipo: activeTab,
          valor: numericValor,
          gerar_saque_pix: activeTab === "cashout" ? gerarSaquePix : true,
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
        if (paymentMode === "pago") {
          toast.success(
            `Envio de ${formatCurrency(numericValor)} para ${selectedPlayer?.nick} registrado como PAGO (Pix).`
          );
        } else if (paymentMode === "parcial") {
          toast.success(
            `Envio de ${formatCurrency(numericValor)} para ${selectedPlayer?.nick}: ${formatCurrency(numericValorPago)} pago (Pix) e ${formatCurrency(fiadoRestante)} pendente.`
          );
        } else {
          toast.success(
            `Envio de ${formatCurrency(numericValor)} para ${selectedPlayer?.nick} registrado como NÃO PAGO.`
          );
        }
      } else if (activeTab === "cashout") {
        if (!gerarSaquePix) {
          toast.success(
            cashoutPreview.creditoMantido > 0
              ? `Fichas removidas! Dívida abatida e ${formatCurrency(cashoutPreview.creditoMantido)} mantido como crédito para ${selectedPlayer?.nick}.`
              : `Fichas de ${formatCurrency(numericValor)} removidas e abatidas do fiado.`
          );
        } else {
          toast.success(
            cashoutPreview.pixLiquido > 0
              ? `Saque registrado! Pix líquido pendente: ${formatCurrency(cashoutPreview.pixLiquido)}.`
              : `Saque de ${formatCurrency(numericValor)} registrado e abatido integralmente das entradas não pagas.`
          );
        }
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

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? undefined : onClose}
      title="Nova Movimentação de Caixa"
      description="Registre envios de fichas (pago, parcial ou fiado), saques ou remoção de fichas."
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
              ? paymentMode === "pago"
                ? "Registrar Fichas (Pago)"
                : paymentMode === "parcial"
                  ? "Registrar Fichas (Parcial)"
                  : "Registrar Fichas (Não Pago)"
              : activeTab === "cashout"
                ? gerarSaquePix
                  ? "Confirmar Saque / Cash-out"
                  : "Remover Fichas (Sem Pix)"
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
                className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-emerald-500 text-zinc-950"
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

          {/* Busca rápida por nick, nome ou ID Suprema */}
          <PlayerSearchCombobox
            label="Jogador"
            required
            players={players}
            value={playerId}
            disabled={submitting}
            onChange={(id) => {
              setPlayerId(id);
              setForcarLimite(false);
              setFormError(null);
            }}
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

          {/* ABA 1: Controle explícito Pago / Parcial / Não Pago */}
          {activeTab === "enviar_fichas" && (
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-medium text-zinc-300">
                Esta entrada já foi paga via Pix? *
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setPaymentMode("pago");
                    setValorPagoParcial("");
                    setForcarLimite(false);
                    setFormError(null);
                  }}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                    paymentMode === "pago"
                      ? "border-emerald-500 bg-emerald-500/10 text-zinc-100 ring-1 ring-emerald-500/30"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      paymentMode === "pago"
                        ? "text-emerald-400"
                        : "text-zinc-600"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold">Sim — Pago (Pix)</p>
                    <p className="text-[11px] text-zinc-400">
                      Pago integralmente
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setPaymentMode("parcial");
                    setForcarLimite(false);
                    setFormError(null);
                  }}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                    paymentMode === "parcial"
                      ? "border-amber-400 bg-amber-400/10 text-zinc-100 ring-1 ring-amber-400/30"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <Wallet
                    className={`h-4 w-4 shrink-0 ${
                      paymentMode === "parcial"
                        ? "text-amber-400"
                        : "text-zinc-600"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold">Pago Parcial</p>
                    <p className="text-[11px] text-zinc-400">
                      Pagou uma parte
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setPaymentMode("fiado");
                    setValorPagoParcial("");
                    setFormError(null);
                  }}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                    paymentMode === "fiado"
                      ? "border-rose-500 bg-rose-500/10 text-zinc-100 ring-1 ring-rose-500/30"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <CreditCard
                    className={`h-4 w-4 shrink-0 ${
                      paymentMode === "fiado"
                        ? "text-rose-400"
                        : "text-zinc-600"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold">Não — Fiado</p>
                    <p className="text-[11px] text-zinc-400">
                      Descontar depois
                    </p>
                  </div>
                </button>
              </div>
            </fieldset>
          )}

          {/* ABA 2: Lista de cards NÃO PAGOS + Modo Saque Pix vs Apenas Remover Fichas */}
          {activeTab === "cashout" && (
            <div className="space-y-3">
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-zinc-300">
                  O que fazer com o saldo restante das fichas? *
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setGerarSaquePix(true)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                      gerarSaquePix
                        ? "border-amber-400 bg-amber-400/10 text-zinc-100 ring-1 ring-amber-400/30"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                    }`}
                  >
                    <Banknote
                      className={`h-4 w-4 shrink-0 ${
                        gerarSaquePix ? "text-amber-400" : "text-zinc-600"
                      }`}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold">Gerar Saque Pix</p>
                      <p className="text-[11px] text-zinc-400">
                        Abate dívidas e envia o líquido para fila de Pix.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setGerarSaquePix(false)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                      !gerarSaquePix
                        ? "border-emerald-500 bg-emerald-500/10 text-zinc-100 ring-1 ring-emerald-500/30"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                    }`}
                  >
                    <Scissors
                      className={`h-4 w-4 shrink-0 ${
                        !gerarSaquePix ? "text-emerald-400" : "text-zinc-600"
                      }`}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold">
                        Apenas Remover Fichas
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Abate dívidas e mantém sobra como crédito (sem Pix).
                      </p>
                    </div>
                  </button>
                </div>
              </fieldset>

              {selectedPlayer && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Entradas marcadas como NÃO PAGAS deste jogador
                    </p>
                    {playerPendingEntries.length === 0 ? (
                      <Badge variant="success">Nenhuma entrada pendente</Badge>
                    ) : (
                      <Badge variant="danger">
                        {playerPendingEntries.length} card(s) a descontar
                      </Badge>
                    )}
                  </div>

                  {playerPendingEntries.length > 0 && (
                    <div className="max-h-36 divide-y divide-zinc-800/80 overflow-y-auto rounded-xl border border-rose-500/30 bg-rose-500/5">
                      {playerPendingEntries.map((entry) => {
                        const restante = Math.max(
                          0,
                          Number(entry.valor ?? 0) -
                            Number(entry.valor_pago_ou_abatido ?? 0)
                        );

                        return (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-zinc-200">
                                Envio em {formatDateTime(entry.created_at)}
                              </p>
                              {entry.observacoes && (
                                <p className="text-zinc-400">
                                  {entry.observacoes}
                                </p>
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
            </div>
          )}

          {/* Campo de Valor Principal + Valor Parcial */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div
              className={
                activeTab === "enviar_fichas" && paymentMode === "parcial"
                  ? ""
                  : "sm:col-span-2"
              }
            >
              <div className="flex items-end gap-2">
                <Input
                  label={
                    activeTab === "enviar_fichas"
                      ? "Valor total das fichas (R$) *"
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

            {activeTab === "enviar_fichas" && paymentMode === "parcial" && (
              <Input
                label="Valor já pago via Pix (R$) *"
                name="valor_pago_parcial"
                type="number"
                min="0.01"
                step="0.01"
                required
                inputClassName="money text-base font-semibold"
                placeholder="0.00"
                value={valorPagoParcial}
                onChange={(event) => {
                  setValorPagoParcial(event.target.value);
                  setFormError(null);
                }}
                disabled={submitting}
              />
            )}
          </div>

          {/* Resumo de Pagamento Parcial */}
          {activeTab === "enviar_fichas" &&
            paymentMode === "parcial" &&
            numericValor > 0 && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-xs">
                <div>
                  <p className="text-zinc-400">Pago agora (Pix)</p>
                  <p className="money mt-0.5 text-sm font-bold text-emerald-400">
                    {formatCurrency(numericValorPago)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Fica pendente (Fiado)</p>
                  <p className="money mt-0.5 text-sm font-bold text-rose-400">
                    {formatCurrency(fiadoRestante)}
                  </p>
                </div>
              </div>
            )}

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
                      {formatCurrency(saldoAtual - fiadoRestante)}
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
            <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-zinc-950 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                {gerarSaquePix
                  ? "Prévia automática do Saque"
                  : "Prévia da Remoção de Fichas"}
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
                  {gerarSaquePix ? (
                    <>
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
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-zinc-200">
                        Crédito mantido no clube (sem Pix):
                      </span>
                      <span className="money text-lg font-bold text-emerald-400">
                        {formatCurrency(cashoutPreview.creditoMantido)}
                      </span>
                    </>
                  )}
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
                  ? "Ex.: Saque fim de sessão ou fichas removidas"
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
