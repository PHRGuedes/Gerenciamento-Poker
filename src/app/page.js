import { AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const envChecks = [
    {
      name: "NEXT_PUBLIC_SUPABASE_URL",
      isConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()),
    },
    {
      name: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      isConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()),
    },
  ];

  const allConfigured = envChecks.every((item) => item.isConfigured);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <section className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/30">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
              Plataforma Suprema • ID 66724
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-100">
              Clube do Ph — Ambiente configurado
            </h1>
          </div>
        </div>

        <p className="mb-6 text-sm text-slate-400">
          Verificação inicial de leitura das variáveis públicas do Supabase no
          servidor Next.js (nenhum valor sensível é exibido).
        </p>

        <div className="space-y-3">
          {envChecks.map(({ name, isConfigured }) => (
            <div
              key={name}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3"
            >
              <code className="font-mono text-xs text-slate-300 sm:text-sm">
                {name}
              </code>

              {isConfigured ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/30">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Configurado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-400 ring-1 ring-amber-500/30">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Pendente
                </span>
              )}
            </div>
          ))}
        </div>

        <footer className="mt-6 border-t border-slate-800 pt-4 text-xs text-slate-500">
          {allConfigured
            ? "Todas as variáveis de ambiente obrigatórias foram detectadas."
            : "Copie o arquivo .env.example para .env.local e preencha as credenciais públicas do projeto Supabase."}
        </footer>
      </section>
    </main>
  );
}
