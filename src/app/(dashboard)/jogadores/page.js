import { Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function JogadoresPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          Jogadores
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Cadastro de membros do Clube do Ph, limites de fiado e situação da
          conta corrente.
        </p>
      </header>

      <EmptyState
        icon={Users}
        title="Módulo de Jogadores pronto para integração"
        description="A listagem dos jogadores cadastrados, busca por nick/ID Suprema, edição de limite de fiado e histórico individual serão implementados na próxima etapa."
      />
    </div>
  );
}
