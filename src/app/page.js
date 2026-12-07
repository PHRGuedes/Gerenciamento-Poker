import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/require-manager";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const { isSuperAdmin } = await requireManager();
  redirect(isSuperAdmin ? "/hub" : "/dashboard");
}
