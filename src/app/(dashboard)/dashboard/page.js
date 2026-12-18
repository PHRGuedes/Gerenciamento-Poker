import { AlertCircle } from "lucide-react";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { requireClubFeature } from "@/lib/auth/require-manager";
import { getDashboardMetrics } from "@/lib/queries/dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { profile, club, features, supabase } =
    await requireClubFeature("dashboard");
  const dashboardData = await getDashboardMetrics(supabase, club);

  if (!dashboardData.ok) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300"
      >
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-rose-400"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold text-rose-200">
            Não foi possível carregar os indicadores do Dashboard.
          </p>
          <p className="mt-1 text-xs text-rose-300/80">
            {dashboardData.error}
          </p>
        </div>
      </div>
    );
  }

  return (
    <DashboardClient
      profile={profile}
      metrics={dashboardData.metrics}
      activePlayers={dashboardData.activePlayers}
      openTables={dashboardData.openTables}
      templates={dashboardData.templates}
      pendingWithdrawals={dashboardData.pendingWithdrawals}
      pendingChipEntries={dashboardData.pendingChipEntries}
      debtors={dashboardData.debtors}
      reconciliations={dashboardData.reconciliations}
      recentTransactions={dashboardData.recentTransactions}
      clubSettings={dashboardData.clubSettings}
      defaults={dashboardData.defaults}
      features={features}
      serverNowIso={new Date().toISOString()}
    />
  );
}
