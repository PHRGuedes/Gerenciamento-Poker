"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { captureSafeException } from "@/lib/monitoring/report-error";

export default function DashboardError({ error, reset }) {
  useEffect(() => {
    captureSafeException(error, {
      area: "dashboard-error-boundary",
      digest: error?.digest ?? "",
    });
    console.error("[dashboard] erro de renderização", error?.digest ?? "");
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-rose-500/30 bg-zinc-900 px-6 py-12 text-center"
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-400 ring-1 ring-rose-500/30">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>

      <h1 className="text-lg font-bold text-zinc-100">
        Algo deu errado ao carregar esta tela
      </h1>

      <p className="mt-2 text-sm leading-relaxed text-zinc-400">
        Não foi possível concluir a operação agora. Seus dados continuam
        seguros. Tente novamente em instantes; se o problema persistir, avise
        o gestor responsável.
      </p>

      <Button
        variant="primary"
        size="md"
        onClick={() => reset()}
        className="mt-6"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>Tentar novamente</span>
      </Button>
    </div>
  );
}
