"use client";

import { startTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const CLUB_SCOPED_TABLES = [
  "transactions",
  "players",
  "poker_tables",
  "table_templates",
  "expenses",
  "partner_withdrawals",
];

export function RealtimeSync({ clubId }) {
  const router = useRouter();
  const timerRef = useRef(null);

  useEffect(() => {
    if (!clubId) return undefined;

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

    const channel = supabase.channel(`club-sync-${clubId}`);

    CLUB_SCOPED_TABLES.forEach((table) => {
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

    channel.subscribe();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [router, clubId]);

  return null;
}
