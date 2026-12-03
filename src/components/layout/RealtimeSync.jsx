"use client";

import { startTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const WATCHED_TABLES = [
  "transactions",
  "players",
  "poker_tables",
  "table_templates",
  "expenses",
  "partner_withdrawals",
  "club_settings",
];

export function RealtimeSync() {
  const router = useRouter();
  const timerRef = useRef(null);

  useEffect(() => {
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

    const channel = supabase.channel("clube-do-ph-sync");

    WATCHED_TABLES.forEach((table) => {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        scheduleRefresh
      );
    });

    channel.subscribe();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
