"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { Badge } from "@/components/ui/Badge";
import { isRouteActive, NAV_ITEMS } from "@/components/layout/Sidebar";

const ROLE_LABELS = {
  gestor: "Gestor Principal",
  socio_gestor: "Sócio-Gestor",
};

export function MobileHeader({ profile, userEmail }) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const roleLabel = ROLE_LABELS[profile?.role] ?? "Gestor";

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900/95 px-4 backdrop-blur-sm lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Abrir menu de navegação"
            aria-expanded={isOpen}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-2 focus:outline-none"
          >
            <span className="truncate text-sm font-bold tracking-tight text-zinc-100">
              Clube do Ph
            </span>
            <Badge variant="success" className="hidden xs:inline-flex">
              66724
            </Badge>
          </Link>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 text-right">
            <p className="max-w-[130px] truncate text-xs font-semibold text-zinc-100">
              {profile?.nick || profile?.nome || "Gestor"}
            </p>
            <p className="text-[11px] text-emerald-400">{roleLabel}</p>
          </div>
        </div>
      </header>

      {/* Backdrop do drawer mobile */}
      <div
        aria-hidden={!isOpen}
        onClick={() => setIsOpen(false)}
        className={`fixed inset-0 z-40 bg-black/75 backdrop-blur-xs transition-opacity duration-200 lg:hidden ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      {/* Drawer lateral deslizante */}
      <aside
        aria-label="Menu de navegação móvel"
        aria-hidden={!isOpen}
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-zinc-800 bg-zinc-900 shadow-2xl transition-transform duration-200 ease-out lg:hidden ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-zinc-800 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 ring-1 ring-emerald-500/30">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-zinc-100">
                Clube do Ph
              </p>
              <p className="text-[11px] text-emerald-400">ID 66724</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Fechar menu de navegação"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition ${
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
            <p className="truncate text-xs text-emerald-400">
              {profile?.nick || roleLabel}
            </p>
            {userEmail && (
              <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
                {userEmail}
              </p>
            )}
          </div>

          <form action={logoutAction}>
            <button
              type="submit"
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm font-medium text-zinc-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sair do painel</span>
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
