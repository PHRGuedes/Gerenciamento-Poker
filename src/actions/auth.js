"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ACTIVE_CLUB_COOKIE } from "@/lib/auth/require-manager";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["gestor", "socio_gestor"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function loginAction(_prevState, formData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return {
      error: "Informe seu e-mail e sua senha para continuar.",
      email,
    };
  }

  if (!EMAIL_REGEX.test(email)) {
    return {
      error: "Informe um endereço de e-mail válido.",
      email,
    };
  }

  const supabase = await createClient();

  const { data: authData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (signInError || !authData?.user) {
    if (signInError?.status === 429) {
      return {
        error:
          "Muitas tentativas consecutivas. Aguarde alguns instantes e tente novamente.",
        email,
      };
    }

    return {
      error:
        "E-mail ou senha inválidos. Verifique suas credenciais e tente novamente.",
      email,
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, nome, nick, role, is_super_admin, ativo")
    .eq("id", authData.user.id)
    .maybeSingle();

  revalidatePath("/", "layout");

  if (
    profileError ||
    !profile ||
    profile.ativo !== true ||
    !ALLOWED_ROLES.has(profile.role)
  ) {
    redirect("/acesso-negado");
  }

  redirect(profile.is_super_admin ? "/hub" : "/dashboard");
}

export async function logoutAction() {
  const supabase = await createClient();
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_CLUB_COOKIE);
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
