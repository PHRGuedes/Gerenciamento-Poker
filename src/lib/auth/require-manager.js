import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["gestor", "socio_gestor"]);

export const requireManager = cache(async function requireManager() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, nome, nick, role, ativo, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.ativo !== true ||
    !ALLOWED_ROLES.has(profile.role)
  ) {
    redirect("/acesso-negado");
  }

  return { user, profile, supabase };
});
