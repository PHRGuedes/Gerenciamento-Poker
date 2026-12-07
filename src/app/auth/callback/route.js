import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["gestor", "socio_gestor"]);

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("club_id, role, is_super_admin, ativo")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.is_super_admin) {
    return NextResponse.redirect(`${origin}/hub`);
  }

  if (
    profile?.ativo === true &&
    profile?.club_id &&
    ALLOWED_ROLES.has(profile.role)
  ) {
    return NextResponse.redirect(`${origin}/dashboard`);
  }

  return NextResponse.redirect(`${origin}/acesso-negado?novo=1`);
}
