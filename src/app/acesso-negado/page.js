import { redirect } from "next/navigation";
import { Clock, LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["gestor", "socio_gestor"]);

export default async function AcessoNegadoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, club_id, email, nome, role, is_super_admin, ativo")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.is_super_admin) {
    redirect("/hub");
  }

  if (
    profile?.ativo === true &&
    profile?.club_id &&
    ALLOWED_ROLES.has(profile.role)
  ) {
    redirect("/dashboard");
  }

  const isWaitingInvite = !profile?.club_id;

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-zinc-950 px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center shadow-2xl">
        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl ring-1 ${
            isWaitingInvite
              ? "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30"
              : "bg-amber-500/10 text-amber-400 ring-amber-500/30"
          }`}
        >
          {isWaitingInvite ? (
            <Clock className="h-6 w-6" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          )}
        </div>

        <h1 className="text-xl font-bold tracking-tight text-zinc-100">
          {isWaitingInvite
            ? "Conta aguardando convite de um clube"
            : "Acesso temporariamente bloqueado"}
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          {isWaitingInvite ? (
            <>
              Sua conta já está cadastrada, mas ainda não foi vinculada a
              nenhum clube. Peça para um gestor do clube convidar este e-mail em{" "}
              <strong className="font-semibold text-zinc-200">
                Configurações → Gestores do Clube
              </strong>
              .
            </>
          ) : (
            <>
              Seu perfil de gestor neste clube está atualmente bloqueado. Caso
              precise de reativação, solicite ao responsável pelo clube.
            </>
          )}
        </p>

        {user?.email && (
          <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs text-zinc-400">
            E-mail cadastrado:{" "}
            <span className="font-mono text-zinc-200">{user.email}</span>
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <a
            href="/acesso-negado"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Verificar se já fui convidado</span>
          </a>

          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 focus:ring-offset-zinc-900"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sair da conta</span>
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
