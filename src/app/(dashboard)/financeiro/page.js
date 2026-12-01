import { Wallet } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function FinanceiroPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          Financeiro
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Controle de despesas operacionais, retiradas de sócios e consolidação
          de resultado líquido do clube.
        </p>
      </header>

      <EmptyState
        icon={Wallet}
        title="Módulo Financeiro em preparação"
        description="O controle de despesas (diamantes Suprema, taxa de liga, rakeback), retiradas dos sócios e cálculo de lastro serão integrados nas próximas etapas."
      />
    </div>
  );
}
