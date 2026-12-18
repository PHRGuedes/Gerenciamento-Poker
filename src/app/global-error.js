"use client";

import { useEffect } from "react";
import { captureSafeException } from "@/lib/monitoring/report-error";

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    captureSafeException(error, {
      area: "global-error-boundary",
      digest: error?.digest ?? "",
    });
  }, [error]);

  return (
    <html lang="pt-BR" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 font-sans text-zinc-100">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-zinc-900 p-6 text-center"
        >
          <h1 className="text-lg font-bold text-zinc-100">
            Erro inesperado na aplicação
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Recarregue a página para continuar. Seus registros no banco não
            foram afetados.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-5 inline-flex h-10 cursor-pointer items-center justify-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            Tentar novamente
          </button>
        </div>
      </body>
    </html>
  );
}
