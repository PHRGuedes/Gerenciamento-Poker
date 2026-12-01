import { Settings } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function ConfiguracoesPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Parâmetros oficiais do Clube do Ph, chave Pix, taxas padrão e divisão
          entre sócios.
        </p>
      </header>

      <EmptyState
        icon={Settings}
        title="Módulo de Configurações em preparação"
        description="A edição da chave Pix, rake padrão, cucurucho, parâmetros da Suprema e divisão societária será habilitada na etapa dedicada."
      />
    </div>
  );
}
