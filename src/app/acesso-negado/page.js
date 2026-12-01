import { LogOut, ShieldAlert } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AcessoNegadoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-zinc-950 px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/30">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="text-xl font-bold tracking-tight text-zinc-100">
          Acesso restrito aos gestores
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          Esta conta não possui permissão de gestor ativa no{" "}
          <strong className="font-semibold text-zinc-200">Clube do Ph</strong>{" "}
          (ID Suprema 66724). Caso precise de liberação, solicite ao gestor
          principal a ativação do seu perfil.
        </p>

        {user?.email && (
          <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs text-zinc-400">
            Conta conectada:{" "}
            <span className="font-mono text-zinc-200">{user.email}</span>
          </div>
        )}

        <form action={logoutAction} className="mt-6">
          <button
            type="submit"
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 focus:ring-offset-zinc-900"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sair da conta</span>
          </button>
        </form>
      </section>
    </main>
  );
}
