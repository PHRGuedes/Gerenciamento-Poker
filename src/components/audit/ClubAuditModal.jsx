"use client";

import { History } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime } from "@/lib/utils/formatters";

const ENTITY_META = {
  jogador: { label: "Jogador", variant: "neutral" },
  despesa: { label: "Despesa", variant: "danger" },
  retirada: { label: "Retirada", variant: "warning" },
  clube: { label: "Clube", variant: "success" },
  conciliacao: { label: "Conciliação", variant: "neutral" },
};

const ACTION_META = {
  criacao: { label: "Criação", variant: "success" },
  edicao: { label: "Edição", variant: "warning" },
  exclusao: { label: "Exclusão", variant: "danger" },
};

export function ClubAuditModal({ isOpen, onClose, logs = [] }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Trilha de Auditoria do Clube"
      description="Histórico automático de alterações em jogadores, despesas, retiradas, conciliações e configurações."
      size="lg"
      footer={
        <Button variant="secondary" size="md" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      {logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-8 text-center text-xs text-zinc-500">
          Nenhum evento de auditoria registrado até o momento.
        </div>
      ) : (
        <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
          {logs.map((log) => {
            const entityMeta = ENTITY_META[log.entidade] ?? {
              label: log.entidade,
              variant: "neutral",
            };
            const actionMeta = ACTION_META[log.acao] ?? {
              label: log.acao,
              variant: "neutral",
            };

            return (
              <div
                key={log.id}
                className="space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={entityMeta.variant}>{entityMeta.label}</Badge>
                    <Badge variant={actionMeta.variant}>{actionMeta.label}</Badge>
                  </div>
                  <span className="text-zinc-500">
                    {formatDateTime(log.performed_at)} •{" "}
                    <strong className="text-zinc-300">
                      {log.performedByName || "Sistema"}
                    </strong>
                  </span>
                </div>

                <p className="font-medium text-zinc-200">{log.resumo}</p>

                {(log.dados_anteriores || log.dados_novos) && (
                  <details className="pt-1 text-[11px] text-zinc-500">
                    <summary className="inline-flex cursor-pointer items-center gap-1 text-zinc-400 hover:text-zinc-200">
                      <History className="h-3 w-3" aria-hidden="true" />
                      <span>Ver detalhes JSON</span>
                    </summary>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {log.dados_anteriores && (
                        <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900/70 p-2 text-[10px] text-zinc-400">
                          {JSON.stringify(log.dados_anteriores, null, 2)}
                        </pre>
                      )}
                      {log.dados_novos && (
                        <pre className="overflow-x-auto rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2 text-[10px] text-emerald-200/80">
                          {JSON.stringify(log.dados_novos, null, 2)}
                        </pre>
                      )}
                    </div>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
