import { AppShell } from "@/components/layout/AppShell";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }) {
  const { user, profile } = await requireManager();

  return (
    <AppShell profile={profile} userEmail={user.email}>
      {children}
    </AppShell>
  );
}
