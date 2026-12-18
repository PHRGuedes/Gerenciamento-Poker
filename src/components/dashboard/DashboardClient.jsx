"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  MessageCircle,
  Plus,
  Scale,
  Send,
  ShieldCheck,
  Spade,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { confirmWithdrawalAction } from "@/actions/transactions";
import { BankReconciliationCard } from "@/components/dashboard/BankReconciliationCard";
import { PlayerFormModal } from "@/components/players/PlayerFormModal";
import { CloseTableModal } from "@/components/tables/CloseTableModal";
import { OpenTableModal } from "@/components/tables/OpenTableModal";
import { NewTransactionModal } from "@/components/transactions/NewTransactionModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDuration,
} from "@/lib/utils/formatters";
import {
  buildDailyClosingMessage,
  buildDailyClosingWhatsAppUrl,
  buildPlayerStatementWhatsAppUrl,
} from "@/lib/utils/whatsapp";

const TX_TYPE_META = {
  buyin_pix: { label: "Buy-in Pix", variant: "success" },
  buyin_fiado: { label: "Buy-in Fiado", variant: "danger" },
  pagamento_fiado: { label: "Quitação Fiado", variant: "success" },
  cashout: { label: "Saque / Cash-out", variant: "warning" },
  ajuste: { label: "Ajuste", variant: "neutral" },
};

export function DashboardClient({
  profile,
  metrics,
  activePlayers,
  openTables,
  templates,
  pendingWithdrawals,
  pendingChipEntries,
  debtors,
  reconciliations = [],
  recentTransactions,
  clubSettings,
  defaults,
  features = null,
  serverNowIso,
}) {
  const fiadoEnabled = features?.fiado !== false;
  const mesasEnabled = features?.mesas !== false;
  const jogadoresEnabled = features?.jogadores !== false;
  const movimentacoesEnabled = features?.movimentacoes !== false;
  const conciliacaoEnabled = features?.conciliacao !== false;
  const agingEnabled = features?.aging !== false;
  const router = useRouter();
  const toast = useToast();

  const [nowTimestamp, setNowTimestamp] = useState(() =>
    new Date(serverNowIso).getTime()
  );

  // Modais de atalho rápido e ação direta
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalKey, setTxModalKey] = useState(0);

  const [openTableModalVisible, setOpenTableModalVisible] = useState(false);
  const [openTableModalKey, setOpenTableModalKey] = useState(0);

  const [playerModalOpen, setPlayerModalOpen] = useState(false);
  const [playerModalKey, setPlayerModalKey] = useState(0);

  const [closingTable, setClosingTable] = useState(null);
  const [closeTableKey, setCloseTableKey] = useState(0);

  const [confirmingWithdrawal, setConfirmingWithdrawal] = useState(null);
  const [confirmingBusy, setConfirmingBusy] = useState(false);
  const [copiedDaily, setCopiedDaily] = useState(false);
  const [expandedSections, setExpandedSections] = useState({
    tables: false,
    withdrawals: false,
    debtors: false,
    recent: false,
  });
  const confirmLock = useRef(false);

  function toggleSection(key) {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleCopyDailyClosing() {
    try {
      const text = buildDailyClosingMessage({ metrics, clubSettings });
      await navigator.clipboard.writeText(text);
      setCopiedDaily(true);
      toast.success("Resumo de fechamento do dia copiado!");
      setTimeout(() => setCopiedDaily(false), 2000);
    } catch {
      toast.error("Não foi possível copiar o resumo do dia.");
    }
  }

  useEffect(() => {
    const interval = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  function handleRefresh() {
    router.refresh();
  }

  async function handleConfirmPixPaid() {
    if (!confirmingWithdrawal || confirmLock.current) return;
    confirmLock.current = true;
    setConfirmingBusy(true);

    try {
      const result = await confirmWithdrawalAction(confirmingWithdrawal.id);
      if (!result?.ok) {
        toast.error(
          result?.error || "Não foi possível confirmar o saque Pix."
        );
        return;
      }

      toast.success(
        `Saque Pix de ${formatCurrency(
          confirmingWithdrawal.valor_saque_pix
        )} para ${confirmingWithdrawal.player?.nick || "jogador"} confirmado!`
      );
      setConfirmingWithdrawal(null);
      handleRefresh();
    } catch {
      toast.error("Erro inesperado ao confirmar saque Pix.");
    } finally {
      confirmLock.current = false;
      setConfirmingBusy(false);
    }
  }

  // Barra visual de cobertura de caixa frente aos saques pendentes
  const coverageRatio =
    metrics.saquesPendentes > 0
      ? Math.max(
          0,
          Math.min(100, (metrics.caixaRealPix / metrics.saquesPendentes) * 100)
        )
      : 100;

  return (
    <div className="space-y-6">
      {/* Banner condicional de Alerta de Liquidez */}
      {metrics.alertaLiquidez && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-rose-500 bg-rose-950 p-4 text-rose-100 shadow-lg shadow-rose-950/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-bold text-rose-100">
                Alerta de Liquidez: Caixa Real insuficiente para os saques
                pendentes!
              </p>
              <p className="mt-0.5 text-xs text-rose-200/90">
                Caixa Real (Pix):{" "}
                <strong className="money">
                  {formatCurrency(metrics.caixaRealPix)}
                </strong>{" "}
                • Saques Pendentes:{" "}
                <strong className="money">
                  {formatCurrency(metrics.saquesPendentes)}
                </strong>{" "}
                • Déficit de{" "}
                <strong className="money text-rose-300">
                  {formatCurrency(metrics.deficitLiquidez)}
                </strong>
                . Priorize a cobrança dos jogadores com fiado em aberto.
              </p>
            </div>
          </div>

          {jogadoresEnabled && (
            <Link
              href="/jogadores?filtro=fiado_aberto"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-900/70 px-3.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-800"
            >
              <span>Cobrar Devedores</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {/* Cabeçalho + Barra de Atalhos Rápidos */}
      <header className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
              Dashboard Executivo
            </h1>
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{profile?.nick || profile?.nome || "Gestor"}</span>
            </Badge>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            {clubSettings?.nome_clube || "Clube"}
            {clubSettings?.id_suprema
              ? ` • ${clubSettings?.plataforma || "Online"} ID ${clubSettings.id_suprema}`
              : clubSettings?.tipo_operacao === "fisica"
                ? " • Clube Presencial"
                : ""}{" "}
            — visão em tempo real de caixa, fiado e mesas.
          </p>
        </div>

        {/* Botões de atalho rápido */}
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {movimentacoesEnabled && (
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setTxModalKey((prev) => prev + 1);
                setTxModalOpen(true);
              }}
            >
              <Coins className="h-4 w-4" aria-hidden="true" />
              <span>Lançar Fichas / Cash-out</span>
            </Button>
          )}

          {mesasEnabled && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setOpenTableModalKey((prev) => prev + 1);
                setOpenTableModalVisible(true);
              }}
            >
              <Spade className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Abrir Mesa</span>
            </Button>
          )}

          {jogadoresEnabled && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setPlayerModalKey((prev) => prev + 1);
                setPlayerModalOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4 text-zinc-300" aria-hidden="true" />
              <span>Novo Jogador</span>
            </Button>
          )}
        </div>
      </header>

      {/* Grid de Cards Financeiros Principais */}
      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 ${
          fiadoEnabled ? "xl:grid-cols-5" : "xl:grid-cols-4"
        }`}
      >
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Caixa Total (Pix)
            </p>
            <p
              className={`money mt-1.5 text-2xl font-bold ${
                metrics.caixaTotalPix >= 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {formatCurrency(metrics.caixaTotalPix)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Saldo real em conta (Jogadores + Rake)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Caixa Jogadores
            </p>
            <p
              className={`money mt-1.5 text-2xl font-bold ${
                metrics.caixaJogadores >= 0
                  ? "text-sky-400"
                  : "text-rose-400"
              }`}
            >
              {formatCurrency(metrics.caixaJogadores)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              (Entradas − Saques) − Rake • sem despesas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Caixa Clube (Rake)
            </p>
            <p
              className={`money mt-1.5 text-2xl font-bold ${
                metrics.caixaNossoEmConta >= 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {formatCurrency(metrics.caixaNossoEmConta)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              {metrics.despesasPendentes > 0 ? (
                <>
                  A pagar:{" "}
                  <span className="money font-semibold text-amber-400">
                    {formatCurrency(metrics.despesasPendentes)}
                  </span>
                </>
              ) : (
                `Rake − Despesas − Retiradas`
              )}
            </p>
          </CardContent>
        </Card>

        {fiadoEnabled && (
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-zinc-400">
                Total a Receber (Fiado)
              </p>
              <p
                className={`money mt-1.5 text-2xl font-bold ${
                  metrics.totalAReceberFiado > 0
                    ? "text-rose-400"
                    : "text-zinc-200"
                }`}
              >
                {formatCurrency(metrics.totalAReceberFiado)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {metrics.debtorsCount} jogador(es) com saldo devedor
              </p>
            </CardContent>
          </Card>
        )}

        <Card
          className={
            metrics.saquesPendentes > 0
              ? "border-amber-400/40 shadow-amber-400/5"
              : ""
          }
        >
          <CardContent className="p-5">
            <p className="text-xs font-medium text-zinc-400">
              Saques Pendentes
            </p>
            <p
              className={`money mt-1.5 text-2xl font-bold ${
                metrics.saquesPendentes > 0
                  ? "text-amber-400"
                  : "text-zinc-200"
              }`}
            >
              {formatCurrency(metrics.saquesPendentes)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {metrics.pendingWithdrawalsCount} solicitação(ões) aguardando Pix
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Card de Movimentação apenas do Dia (Hoje) */}
      <Card>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <CalendarDays
              className="h-5 w-5 text-emerald-500"
              aria-hidden="true"
            />
            <div>
              <CardTitle>
                Movimentação do Dia ({formatDate(metrics.todayIso)})
              </CardTitle>
              <p className="text-xs text-zinc-400">
                Resumo exclusivo das operações registradas hoje no fuso de
                Brasília.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">
              {metrics.daily?.movimentacoesDiaCount ?? 0} lançamento(s) hoje
            </Badge>
            <Badge variant="success" className="money">
              Rake hoje: {formatCurrency(metrics.daily?.rakeDia ?? 0)}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopyDailyClosing}
            >
              {copiedDaily ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedDaily ? "Copiado!" : "Copiar Resumo"}</span>
            </Button>
            <a
              href={buildDailyClosingWhatsAppUrl({ metrics, clubSettings })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>WhatsApp</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Fichas Enviadas Hoje
              </p>
              <p className="money mt-1 text-lg font-bold text-zinc-100">
                {formatCurrency(metrics.daily?.fichasEnviadasDia ?? 0)}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                {metrics.daily?.enviosDiaCount ?? 0} envio(s) registrado(s)
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Entradas Pix Hoje
              </p>
              <p className="money mt-1 text-lg font-bold text-emerald-400">
                + {formatCurrency(metrics.daily?.entradasPixDia ?? 0)}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Buy-ins e quitações recebidas hoje
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                Saques Pix Pagos Hoje
              </p>
              <p className="money mt-1 text-lg font-bold text-rose-400">
                - {formatCurrency(metrics.daily?.saquesPagosDia ?? 0)}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Transferências de saque concluídas hoje
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-emerald-400">
                Saldo Líquido Pix (Hoje)
              </p>
              <p
                className={`money mt-1 text-xl font-bold ${
                  (metrics.daily?.saldoPixDia ?? 0) >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {formatCurrency(metrics.daily?.saldoPixDia ?? 0)}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Entradas Pix − Saques pagos hoje
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Card de Equação de Lastro */}
      <Card
        className={
          metrics.alertaLiquidez
            ? "border-rose-500/40"
            : "border-emerald-500/25"
        }
      >
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Scale
              className={`h-5 w-5 ${
                metrics.alertaLiquidez ? "text-rose-400" : "text-emerald-500"
              }`}
              aria-hidden="true"
            />
            <div>
              <CardTitle>Equação de Lastro Financeiro</CardTitle>
              <p className="text-xs text-zinc-400">
                Conferência em tempo real da cobertura do clube frente às fichas
                e saques em circulação.
              </p>
            </div>
          </div>

          <Badge variant={metrics.alertaLiquidez ? "danger" : "success"}>
            {metrics.alertaLiquidez
              ? "Atenção: Liquidez Baixa"
              : "Caixa Saudável"}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                (+) Caixa Total Pix
              </p>
              <p
                className={`money mt-1 text-lg font-bold ${
                  metrics.caixaTotalPix >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {formatCurrency(metrics.caixaTotalPix)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                (+) Fiado a Receber
              </p>
              <p className="money mt-1 text-lg font-bold text-zinc-100">
                {formatCurrency(metrics.totalAReceberFiado)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                (−) Saques Pendentes
              </p>
              <p
                className={`money mt-1 text-lg font-bold ${
                  metrics.saquesPendentes > 0
                    ? "text-amber-400"
                    : "text-zinc-300"
                }`}
              >
                {formatCurrency(metrics.saquesPendentes)}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-emerald-400">
                (=) Lastro Calculado
              </p>
              <p
                className={`money mt-1 text-xl font-bold ${
                  metrics.lastroCalculado >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {formatCurrency(metrics.lastroCalculado)}
              </p>
            </div>
          </div>

          {/* Barra simples de cobertura imediata de caixa */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Cobertura imediata em conta Pix vs. Saques Pendentes</span>
              <span className="money font-semibold text-zinc-200">
                {metrics.saquesPendentes > 0
                  ? `${coverageRatio.toFixed(0)}% coberto`
                  : "100% (sem saques pendentes)"}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all ${
                  metrics.alertaLiquidez ? "bg-rose-500" : "bg-emerald-500"
                }`}
                style={{ width: `${coverageRatio}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Conciliação Bancária */}
      {conciliacaoEnabled && (
        <BankReconciliationCard
          caixaTotalPix={metrics.caixaTotalPix}
          reconciliations={reconciliations}
          onSuccess={handleRefresh}
        />
      )}

      {/* Painel Operacional em 2 Colunas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* COLUNA ESQUERDA: Mesas Abertas + Saques Aguardando Pix */}
        <div className="space-y-6">
          {/* Mesas Abertas Agora */}
          {mesasEnabled && (
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Spade
                    className="h-4 w-4 text-amber-400"
                    aria-hidden="true"
                  />
                  <CardTitle>Mesas Abertas Agora</CardTitle>
                </div>
                <Link
                  href="/mesas"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  <span>Gerenciar mesas</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>

              <CardContent className="space-y-3">
                {openTables.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-6 text-center">
                    <p className="text-sm text-zinc-400">
                      Nenhuma mesa aberta no momento.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setOpenTableModalKey((prev) => prev + 1);
                        setOpenTableModalVisible(true);
                      }}
                      className="mt-3"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Abrir Mesa</span>
                    </Button>
                  </div>
                ) : (
                  <>
                    {(expandedSections.tables
                      ? openTables
                      : openTables.slice(0, 2)
                    ).map((table) => (
                      <div
                        key={table.id}
                        className="flex flex-col gap-3 rounded-xl border border-amber-400/30 bg-zinc-950/75 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400"
                              aria-hidden="true"
                            />
                            <p className="truncate font-semibold text-zinc-100">
                              {table.nome_mesa}
                            </p>
                          </div>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            {table.modalidade} • {table.blinds_ou_buyin}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-400">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {formatDuration(table.opened_at, nowTimestamp)}
                            </span>
                          </p>
                        </div>

                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setClosingTable(table);
                            setCloseTableKey((prev) => prev + 1);
                          }}
                          className="shrink-0"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Fechar Mesa</span>
                        </Button>
                      </div>
                    ))}

                    {openTables.length > 2 && (
                      <button
                        type="button"
                        onClick={() => toggleSection("tables")}
                        className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 py-2 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                      >
                        {expandedSections.tables ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Recolher</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Expandir ({openTables.length} mesas)</span>
                          </>
                        )}
                      </button>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* Saques Aguardando Pix */}
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Send className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <CardTitle>Saques Aguardando Pix</CardTitle>
              </div>
              <Link
                href="/movimentacoes"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
              >
                <span>Ver todos ({metrics.pendingWithdrawalsCount})</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>

            <CardContent className="space-y-3">
              {pendingWithdrawals.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-5 text-center text-xs text-emerald-400">
                  Nenhum saque Pix pendente no momento.
                </div>
              ) : (
                <>
                  {(expandedSections.withdrawals
                    ? pendingWithdrawals
                    : pendingWithdrawals.slice(0, 2)
                  ).map((tx) => (
                    <div
                      key={tx.id}
                      className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/75 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-zinc-100">
                          {tx.player?.nick || "Jogador"}{" "}
                          <span className="text-xs font-normal text-zinc-400">
                            ({tx.player?.nome || "—"})
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {formatDateTime(tx.created_at)}
                          {Number(tx.valor_abatido_fiado ?? 0) > 0
                            ? ` • Abatido: ${formatCurrency(
                                tx.valor_abatido_fiado
                              )}`
                            : ""}
                        </p>
                        <p className="money mt-1 text-sm font-bold text-amber-400">
                          Pix líquido: {formatCurrency(tx.valor_saque_pix)}
                        </p>
                      </div>

                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setConfirmingWithdrawal(tx)}
                        className="shrink-0"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Confirmar Pix Pago</span>
                      </Button>
                    </div>
                  ))}

                  {pendingWithdrawals.length > 2 && (
                    <button
                      type="button"
                      onClick={() => toggleSection("withdrawals")}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 py-2 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                    >
                      {expandedSections.withdrawals ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Recolher</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Expandir ({pendingWithdrawals.length} saques)
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* COLUNA DIREITA: Devedores com Fiado em Aberto + Últimas Movimentações */}
        <div className="space-y-6">
          {/* Devedores com Fiado em Aberto */}
          {fiadoEnabled && (
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className="h-4 w-4 text-rose-400"
                    aria-hidden="true"
                  />
                  <CardTitle>Devedores com Fiado em Aberto</CardTitle>
                </div>
                <Link
                  href={jogadoresEnabled ? "/jogadores?filtro=fiado_aberto" : "/dashboard"}
                  className={`inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 ${
                    jogadoresEnabled ? "" : "hidden"
                  }`}
                >
                  <span>Ver todos ({debtors.length})</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>

              <CardContent className="space-y-2.5">
                {debtors.length === 0 ? (
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-5 text-center text-xs text-emerald-400">
                    Nenhum jogador com fiado em aberto — tudo quitado!
                  </div>
                ) : (
                  <>
                    {(expandedSections.debtors
                      ? debtors
                      : debtors.slice(0, 2)
                    ).map((player) => {
                      const divida = Math.abs(Number(player.saldo_atual ?? 0));
                      const waUrl = buildPlayerStatementWhatsAppUrl({
                        player,
                        clubSettings,
                        recentTransactions: [],
                      });

                      return (
                        <div
                          key={player.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-zinc-100">
                                {player.nick}
                              </p>
                              {agingEnabled && Number(player.debtAgeDays ?? 0) >= 7 && (
                                <Badge
                                  variant={
                                    player.debtAgeDays >= 15 ? "danger" : "warning"
                                  }
                                >
                                  Há {player.debtAgeDays}d
                                </Badge>
                              )}
                            </div>
                            <p className="truncate text-xs text-zinc-400">
                              {player.nome}
                              {player.id_suprema && (
                                <>
                                  {" "}
                                  •{" "}
                                  <span className="font-mono text-zinc-500">
                                    ID {player.id_suprema}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="money text-sm font-bold text-rose-400">
                              {formatCurrency(divida)}
                            </span>

                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Cobrar ${player.nick} no WhatsApp`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
                            >
                              <MessageCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Cobrar</span>
                              <ExternalLink
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </a>
                          </div>
                        </div>
                      );
                    })}

                    {debtors.length > 2 && (
                      <button
                        type="button"
                        onClick={() => toggleSection("debtors")}
                        className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 py-2 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                      >
                        {expandedSections.debtors ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Recolher</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Expandir ({debtors.length} devedores)</span>
                          </>
                        )}
                      </button>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* Últimas 8 Movimentações */}
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp
                  className="h-4 w-4 text-emerald-500"
                  aria-hidden="true"
                />
                <CardTitle>Últimas Movimentações</CardTitle>
              </div>
              {movimentacoesEnabled && (
                <Link
                  href="/movimentacoes"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  <span>Livro-razão</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </CardHeader>

            <CardContent className="space-y-2">
              {recentTransactions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-5 text-center text-xs text-zinc-500">
                  Nenhuma movimentação registrada ainda.
                </div>
              ) : (
                <>
                  <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/60">
                    {(expandedSections.recent
                      ? recentTransactions
                      : recentTransactions.slice(0, 3)
                    ).map((tx) => {
                      const meta = TX_TYPE_META[tx.tipo] ?? {
                        label: tx.tipo,
                        variant: "neutral",
                      };

                      return (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-zinc-100">
                                {tx.player?.nick || "Jogador"}
                              </span>
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                            </div>
                            <p className="mt-0.5 text-[11px] text-zinc-500">
                              {formatDateTime(tx.created_at)}
                              {tx.createdByName
                                ? ` • ${tx.createdByName}`
                                : ""}
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="money text-sm font-bold text-zinc-100">
                              {formatCurrency(tx.valor)}
                            </p>
                            {tx.tipo === "cashout" &&
                              Number(tx.valor_saque_pix ?? 0) > 0 && (
                                <p
                                  className={`money text-[11px] ${
                                    tx.status_saque === "pago"
                                      ? "text-emerald-400"
                                      : "text-amber-400"
                                  }`}
                                >
                                  Pix: {formatCurrency(tx.valor_saque_pix)}
                                </p>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {recentTransactions.length > 3 && (
                    <button
                      type="button"
                      onClick={() => toggleSection("recent")}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 py-2 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                    >
                      {expandedSections.recent ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Recolher</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Expandir ({recentTransactions.length} últimas)
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Modais reutilizados dos módulos existentes */}
      <NewTransactionModal
        key={txModalKey}
        isOpen={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        initialTab="enviar_fichas"
        players={activePlayers}
        pendingEntries={pendingChipEntries}
        fiadoEnabled={fiadoEnabled}
        onSuccess={handleRefresh}
      />

      {mesasEnabled && (
        <>
          <OpenTableModal
            key={openTableModalKey}
            isOpen={openTableModalVisible}
            onClose={() => setOpenTableModalVisible(false)}
            templates={templates}
            defaults={defaults}
            onSuccess={handleRefresh}
          />

          <CloseTableModal
            key={closeTableKey}
            isOpen={Boolean(closingTable)}
            onClose={() => setClosingTable(null)}
            table={closingTable}
            onSuccess={handleRefresh}
          />
        </>
      )}

      <PlayerFormModal
        key={playerModalKey}
        isOpen={playerModalOpen}
        onClose={() => setPlayerModalOpen(false)}
        player={null}
        onSuccess={handleRefresh}
      />

      {/* Confirmação dupla para Confirmar Pix Pago no Dashboard */}
      <Modal
        isOpen={Boolean(confirmingWithdrawal)}
        onClose={
          confirmingBusy ? undefined : () => setConfirmingWithdrawal(null)
        }
        title="Confirmar pagamento de Saque Pix"
        description="Confirme apenas após transferir o valor líquido via Pix para o jogador."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={confirmingBusy}
              onClick={() => setConfirmingWithdrawal(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={confirmingBusy}
              onClick={handleConfirmPixPaid}
            >
              Confirmar Pix Pago
            </Button>
          </>
        }
      >
        {confirmingWithdrawal && (
          <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-400">Jogador:</span>
              <span className="font-semibold text-zinc-100">
                {confirmingWithdrawal.player?.nick}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-400">Valor Pix líquido:</span>
              <span className="money font-bold text-emerald-400">
                {formatCurrency(confirmingWithdrawal.valor_saque_pix)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
