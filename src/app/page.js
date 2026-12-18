import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/require-manager";
import { getDefaultClubRoute } from "@/lib/clubs/theme";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const { isSuperAdmin, features } = await requireManager();
  redirect(isSuperAdmin ? "/hub" : getDefaultClubRoute(features));
}
