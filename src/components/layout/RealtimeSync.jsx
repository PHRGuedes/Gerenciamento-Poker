"use client";

import { startTransition, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const FALLBACK_CONFIG = {
  tables: [
    "transactions",
    "players",
    "poker_tables",
    "table_templates",
    "expenses",
    "partner_withdrawals",
    "bank_reconciliations",
  ],
  watchClub: true,
};

const ROUTE_REALTIME_CONFIG = [
  {
    prefix: "/dashboard",
    tables: FALLBACK_CONFIG.tables,
    watchClub: true,
  },
  {
    prefix: "/movimentacoes",
    tables: ["transactions", "players"],
    watchClub: true,
  },
  {
    prefix: "/jogadores",
    tables: ["players", "transactions"],
    watchClub: true,
  },
  {
    prefix: "/mesas",
    tables: ["poker_tables", "table_templates", "partner_withdrawals"],
    watchClub: true,
  },
  {
    prefix: "/financeiro",
    tables: [
      "poker_tables",
      "expenses",
      "partner_withdrawals",
      "club_audit_logs",
    ],
    watchClub: true,
  },
  {
    prefix: "/configuracoes",
    tables: ["club_audit_logs"],
    watchClub: true,
  },
  {
    prefix: "/hub",
    tables: [],
    watchClub: true,
  },
];

function resolveRealtimeConfig(pathname) {
  if (!pathname) return FALLBACK_CONFIG;

  const matched = ROUTE_REALTIME_CONFIG.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)
  );

  return matched ?? FALLBACK_CONFIG;
}

export function RealtimeSync({ clubId }) {
  const router = useRouter();
  const pathname = usePathname();
  const timerRef = useRef(null);

  const config = resolveRealtimeConfig(pathname);
  const tablesKey = config.tables.join(",");
  const watchClub = config.watchClub;

  useEffect(() => {
    if (!clubId) return undefined;

    const tables = tablesKey ? tablesKey.split(",") : [];
    if (tables.length === 0 && !watchClub) return undefined;

    const supabase = createClient();

    function scheduleRefresh() {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        startTransition(() => {
          router.refresh();
        });
      }, 500);
    }

    const channel = supabase.channel(
      `club-sync-${clubId}-${tablesKey || "club-only"}-${watchClub ? "1" : "0"}`
    );

    tables.forEach((table) => {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: `club_id=eq.${clubId}`,
        },
        scheduleRefresh
      );
    });

    if (watchClub) {
      channel.on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "clubs",
          filter: `id=eq.${clubId}`,
        },
        scheduleRefresh
      );
    }

    channel.subscribe();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [router, clubId, tablesKey, watchClub]);

  return null;
}
