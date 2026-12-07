import { AppShell } from "@/components/layout/AppShell";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }) {
  const { user, profile, club, isSuperAdmin, supabase } =
    await requireManager();

  let allClubs = [];
  if (isSuperAdmin) {
    const { data } = await supabase
      .from("clubs")
      .select("id, nome, theme_color, tipo_operacao, ativo")
      .order("created_at", { ascending: true });
    allClubs = data ?? [];
  }

  return (
    <AppShell
      profile={profile}
      userEmail={user.email}
      club={club}
      isSuperAdmin={isSuperAdmin}
      allClubs={allClubs}
    >
      {children}
    </AppShell>
  );
}
