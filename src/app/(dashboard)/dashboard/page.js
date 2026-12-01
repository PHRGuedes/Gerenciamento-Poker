import { LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

const ROLE_LABELS = {
  gestor: "Gestor Principal",
  socio_gestor: "Sócio-Gestor",
};

export default async function DashboardPage() {
  const { user, profile } = await requireManager();
  const roleLabel = ROLE_LABELS[profile.role] ?? profile.role;

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-zinc-950 px-4 py-12">
      <section className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 ring-1 ring-emerald-500/30">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-500">
                Clube do Ph • Suprema ID 66724
              </p>
              <h1 className="text-xl font-bold tracking-tight text-zinc-100">
                Painel Administrativo
              </h1>
            </div>
          </div>

          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm font-semibold text-zinc-100 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sair</span>
            </button>
          </form>
        </div>

        <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-500">
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>Sessão Autenticada</span>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-zinc-500">Nome do Gestor</dt>
              <dd className="mt-0.5 font-semibold text-zinc-100">
                {profile.nome}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-500">Nick Suprema</dt>
              <dd className="mt-0.5 font-semibold text-emerald-400">
                {profile.nick || "—"}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-500">Função</dt>
              <dd className="mt-0.5 font-medium text-zinc-200">{roleLabel}</dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-500">E-mail</dt>
              <dd className="mt-0.5 truncate font-mono text-xs text-zinc-300">
                {user.email}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
