import Link from "next/link";
import { Compass } from "lucide-react";

export const metadata = {
  title: "Página não encontrada — Clube do Ph",
};

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-zinc-950 px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 ring-1 ring-emerald-500/30">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>

        <p className="money text-4xl font-bold tracking-tight text-emerald-400">
          404
        </p>
        <h1 className="mt-2 text-lg font-bold text-zinc-100">
          Página não encontrada
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          O endereço acessado não existe ou foi movido. Volte ao painel para
          continuar a operação do Clube do Ph.
        </p>

        <Link
          href="/dashboard"
          className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900"
        >
          Voltar ao Dashboard
        </Link>
      </section>
    </main>
  );
}
