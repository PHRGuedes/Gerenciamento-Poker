"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Spade,
  Users,
  Wallet,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { Badge } from "@/components/ui/Badge";

export const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Jogadores",
    href: "/jogadores",
    icon: Users,
  },
  {
    label: "Caixa e Fichas",
    href: "/movimentacoes",
    icon: ArrowLeftRight,
  },
  {
    label: "Mesas e Rake",
    href: "/mesas",
    icon: Spade,
  },
  {
    label: "Financeiro",
    href: "/financeiro",
    icon: Wallet,
  },
  {
    label: "Configurações",
    href: "/configuracoes",
    icon: Settings,
  },
];

const ROLE_LABELS = {
  gestor: "Gestor Principal",
  socio_gestor: "Sócio-Gestor",
};

export function isRouteActive(pathname, href) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ profile, userEmail }) {
  const pathname = usePathname();
  const roleLabel = ROLE_LABELS[profile?.role] ?? "Gestor";

  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col border-r border-zinc-800 bg-zinc-900">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-zinc-800 px-5">
        <Link
          href="/dashboard"
          className="flex min-w-0 items-center gap-2.5 focus:outline-none"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 ring-1 ring-emerald-500/30">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-zinc-100">
              Clube do Ph
            </p>
            <p className="text-[11px] font-medium text-zinc-400">Suprema</p>
          </div>
        </Link>

        <Badge variant="success">ID 66724</Badge>
      </div>

      <nav aria-label="Menu principal" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition ${
                active
                  ? "bg-emerald-500/10 text-emerald-400 ring-1 ring-inset ring-emerald-500/25"
                  : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100"
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  active ? "text-emerald-500" : "text-zinc-500"
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-zinc-800 p-4">
        <div className="mb-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5">
          <p className="truncate text-sm font-semibold text-zinc-100">
            {profile?.nome || "Gestor"}
          </p>
          <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="truncate text-emerald-400">
              {profile?.nick || roleLabel}
            </span>
            <span className="shrink-0 text-[11px] text-zinc-500">
              {roleLabel}
            </span>
          </div>
          {userEmail && (
            <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
              {userEmail}
            </p>
          )}
        </div>

        <form action={logoutAction}>
          <button
            type="submit"
            className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm font-medium text-zinc-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sair do painel</span>
          </button>
        </form>
      </div>
    </aside>
  );
}
