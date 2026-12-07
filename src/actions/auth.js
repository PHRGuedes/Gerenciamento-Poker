"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ACTIVE_CLUB_COOKIE } from "@/lib/auth/require-manager";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["gestor", "socio_gestor"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function resolveAuthRedirectUrl() {
  const headerStore = await headers();
  const origin = headerStore.get("origin");
  if (origin) return `${origin}/auth/callback`;

  const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") || "https";
  return host ? `${proto}://${host}/auth/callback` : undefined;
}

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

    const msg = String(signInError?.message ?? "").toLowerCase();
    if (msg.includes("email not confirmed")) {
      return {
        error:
          "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada e clique no link de confirmação.",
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
    .select("id, club_id, nome, nick, role, is_super_admin, ativo")
    .eq("id", authData.user.id)
    .maybeSingle();

  revalidatePath("/", "layout");

  if (profileError || !profile) {
    redirect("/acesso-negado");
  }

  if (profile.is_super_admin) {
    redirect("/hub");
  }

  if (
    profile.ativo !== true ||
    !profile.club_id ||
    !ALLOWED_ROLES.has(profile.role)
  ) {
    redirect("/acesso-negado");
  }

  redirect("/dashboard");
}

export async function signupAction(_prevState, formData) {
  const nome = String(formData.get("nome") ?? "").trim();
  const nick = String(formData.get("nick") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (nome.length < 2) {
    return {
      error: "Informe seu nome completo (mínimo 2 caracteres).",
      successMessage: null,
      email,
      nome,
      nick,
    };
  }

  if (!EMAIL_REGEX.test(email)) {
    return {
      error: "Informe um endereço de e-mail válido.",
      successMessage: null,
      email,
      nome,
      nick,
    };
  }

  if (password.length < 6) {
    return {
      error: "A senha deve ter pelo menos 6 caracteres.",
      successMessage: null,
      email,
      nome,
      nick,
    };
  }

  if (password !== confirmPassword) {
    return {
      error: "As senhas informadas não coincidem.",
      successMessage: null,
      email,
      nome,
      nick,
    };
  }

  const supabase = await createClient();
  const emailRedirectTo = await resolveAuthRedirectUrl();

  const { data: authData, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      ...(emailRedirectTo ? { emailRedirectTo } : {}),
      data: {
        nome,
        nick: nick || null,
      },
    },
  });

  if (signUpError) {
    const code = String(signUpError.code ?? "").toLowerCase();
    const message = String(signUpError.message ?? "").toLowerCase();

    if (signUpError.status === 429) {
      return {
        error:
          "Muitas tentativas seguidas. Aguarde alguns instantes antes de tentar novamente.",
        successMessage: null,
        email,
        nome,
        nick,
      };
    }

    if (
      code === "user_already_exists" ||
      message.includes("already registered") ||
      message.includes("already exists")
    ) {
      return {
        error:
          "Este e-mail já possui uma conta cadastrada. Acesse a aba Entrar para fazer login.",
        successMessage: null,
        email,
        nome,
        nick,
      };
    }

    return {
      error:
        signUpError.message ||
        "Não foi possível concluir o cadastro. Tente novamente.",
      successMessage: null,
      email,
      nome,
      nick,
    };
  }

  // Supabase pode retornar identities vazio quando confirmação de e-mail está ativa e e-mail já existe
  if (
    authData?.user &&
    Array.isArray(authData.user.identities) &&
    authData.user.identities.length === 0
  ) {
    return {
      error:
        "Este e-mail já está cadastrado. Tente fazer login ou verifique sua caixa de entrada.",
      successMessage: null,
      email,
      nome,
      nick,
    };
  }

  if (authData?.session && authData?.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, club_id, role, is_super_admin, ativo")
      .eq("id", authData.user.id)
      .maybeSingle();

    revalidatePath("/", "layout");

    if (profile?.is_super_admin) {
      redirect("/hub");
    }

    if (
      profile?.ativo === true &&
      profile?.club_id &&
      ALLOWED_ROLES.has(profile.role)
    ) {
      redirect("/dashboard");
    }

    redirect("/acesso-negado?novo=1");
  }

  return {
    error: null,
    successMessage: `Conta criada para ${email}! Verifique sua caixa de entrada (e spam) para confirmar o e-mail e depois entre no painel.`,
    email,
    nome: "",
    nick: "",
  };
}

export async function logoutAction() {
  const supabase = await createClient();
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_CLUB_COOKIE);
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
