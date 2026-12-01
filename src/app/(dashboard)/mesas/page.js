import { Spade } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function MesasPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          Mesas e Rake
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Abertura rápida a partir de modelos, acompanhamento de mesas abertas e
          fechamento com apuração manual de rake.
        </p>
      </header>

      <EmptyState
        icon={Spade}
        title="Módulo de Mesas e Rake em preparação"
        description="O gerenciamento de modelos de mesa, cronômetro de mesas ativas e fechamento com registro de rake gerado serão implementados nas próximas etapas."
      />
    </div>
  );
}
