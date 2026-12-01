import { ArrowLeftRight } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function MovimentacoesPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          Caixa e Fichas
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Lançamentos de buy-in via Pix, buy-in fiado, pagamentos de dívida e
          confirmação de saques (cashout).
        </p>
      </header>

      <EmptyState
        icon={ArrowLeftRight}
        title="Módulo de Caixa e Fichas em preparação"
        description="Os lançamentos transacionais conectados às funções RPC do Supabase e a fila de saques Pix pendentes estarão disponíveis nas próximas etapas."
      />
    </div>
  );
}
