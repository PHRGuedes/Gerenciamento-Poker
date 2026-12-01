import { LayoutDashboard, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { requireManager } from "@/lib/auth/require-manager";

const ROLE_LABELS = {
  gestor: "Gestor Principal",
  socio_gestor: "Sócio-Gestor",
};

export default async function DashboardPage() {
  const { user, profile } = await requireManager();
  const roleLabel = ROLE_LABELS[profile.role] ?? profile.role;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Visão geral operacional e financeira do Clube do Ph (Suprema ID
            66724).
          </p>
        </div>

        <Badge variant="success">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{roleLabel}</span>
        </Badge>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Sessão do Gestor</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <dt className="text-xs text-zinc-500">Nome</dt>
              <dd className="mt-1 font-semibold text-zinc-100">
                {profile.nome}
              </dd>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <dt className="text-xs text-zinc-500">Nick Suprema</dt>
              <dd className="mt-1 font-semibold text-emerald-400">
                {profile.nick || "—"}
              </dd>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <dt className="text-xs text-zinc-500">Conta autenticada</dt>
              <dd className="mt-1 truncate font-mono text-xs text-zinc-300">
                {user.email}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <EmptyState
        icon={LayoutDashboard}
        title="Indicadores do Dashboard em construção"
        description="Os cartões de lastro financeiro, saldo de fiado, saques pendentes, rake acumulado e mesas abertas serão conectados nas próximas etapas."
      />
    </div>
  );
}
