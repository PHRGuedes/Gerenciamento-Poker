"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Building2,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Spade,
  Users,
  Wallet,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { selectActiveClubAction } from "@/actions/hub";
import { getClubTheme, getDefaultClubRoute } from "@/lib/clubs/theme";

export const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    featureKey: "dashboard",
  },
  {
    label: "Jogadores",
    href: "/jogadores",
    icon: Users,
    featureKey: "jogadores",
  },
  {
    label: "Caixa e Fichas",
    href: "/movimentacoes",
    icon: ArrowLeftRight,
    featureKey: "movimentacoes",
  },
  {
    label: "Mesas e Rake",
    href: "/mesas",
    icon: Spade,
    featureKey: "mesas",
  },
  {
    label: "Financeiro",
    href: "/financeiro",
    icon: Wallet,
    featureKey: "financeiro",
  },
  {
    label: "Configurações",
    href: "/configuracoes",
    icon: Settings,
    featureKey: "configuracoes",
  },
];

const ROLE_LABELS = {
  gestor: "Gestor Principal",
  socio_gestor: "Sócio-Gestor",
};

export function isRouteActive(pathname, href) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getVisibleNavItems(features) {
  return NAV_ITEMS.filter((item) => {
    if (!item.featureKey) return true;
    return features?.[item.featureKey] !== false;
  });
}

export function Sidebar({
  profile,
  userEmail,
  club,
  isSuperAdmin = false,
  allClubs = [],
}) {
  const pathname = usePathname();
  const [switching, startSwitching] = useTransition();
  const roleLabel = isSuperAdmin
    ? "Admin Geral (SaaS)"
    : (ROLE_LABELS[profile?.role] ?? "Gestor");
  const theme = getClubTheme(club?.theme_color);
  const visibleItems = getVisibleNavItems(club?.features);
  const homeHref = getDefaultClubRoute(club?.features);

  function handleClubSwitch(nextClubId) {
    if (!nextClubId || nextClubId === club?.id) return;
    startSwitching(async () => {
      await selectActiveClubAction(nextClubId, "/dashboard");
    });
  }

  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col border-r border-zinc-800 bg-zinc-900 print:hidden">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-zinc-800 px-5">
        <Link
          href={homeHref}
          className="flex min-w-0 items-center gap-2.5 focus:outline-none"
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${theme.accentSoftBg} ${theme.accentIcon} ring-1 ${theme.accentSoftRing}`}
          >
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-zinc-100">
              {club?.nome || "Clube do Ph"}
            </p>
            <p className="truncate text-[11px] font-medium text-zinc-400">
              {club?.plataforma || "Suprema"}
            </p>
          </div>
        </Link>

        {club?.id_suprema && (
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${theme.badgeClass}`}
          >
            ID {club.id_suprema}
          </span>
        )}
      </div>

      {isSuperAdmin && (
        <div className="border-b border-zinc-800 px-3 py-3 space-y-2 bg-zinc-950/40">
          <Link
            href="/hub"
            className={`flex h-9 items-center gap-2.5 rounded-xl px-3 text-xs font-semibold transition ${
              isRouteActive(pathname, "/hub")
                ? theme.navActive
                : "border border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-700 hover:text-zinc-100"
            }`}
          >
            <Building2 className={`h-4 w-4 ${theme.accentIcon}`} aria-hidden="true" />
            <span>Hub de Casas ({allClubs.length})</span>
          </Link>

          {allClubs.length > 1 && (
            <select
              aria-label="Trocar casa ativa"
              value={club?.id || ""}
              disabled={switching}
              onChange={(e) => handleClubSwitch(e.target.value)}
              className="h-9 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 text-xs font-medium text-zinc-200 outline-none focus:border-zinc-600 disabled:opacity-50"
            >
              {allClubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} {c.ativo ? "" : "(Inativa)"}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <nav
        aria-label="Menu principal"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition ${
                active
                  ? theme.navActive
                  : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100"
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  active ? theme.accentIcon : "text-zinc-500"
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
            <span className={`truncate ${theme.accentText}`}>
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
