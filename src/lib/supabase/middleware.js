import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

function copyResponseCookies(sourceResponse, targetResponse) {
  sourceResponse.cookies.getAll().forEach((cookie) => {
    targetResponse.cookies.set(cookie);
  });
  return targetResponse;
}

export async function updateSession(request) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        supabaseResponse = NextResponse.next({
          request,
        });

        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });

        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        }
      },
    },
  });

  // Valida o JWT diretamente no servidor Supabase Auth (nunca usar apenas getSession)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isLoginRoute = pathname === "/login" || pathname.startsWith("/login/");
  const isSignupRoute =
    pathname === "/cadastro" || pathname.startsWith("/cadastro/");
  const isCallbackRoute =
    pathname === "/auth/callback" || pathname.startsWith("/auth/callback/");
  const isAccessDeniedRoute =
    pathname === "/acesso-negado" || pathname.startsWith("/acesso-negado/");

  const isAuthPage = isLoginRoute || isSignupRoute;
  const isPublicRoute = isAuthPage || isAccessDeniedRoute || isCallbackRoute;

  // 1. Usuário não autenticado tentando acessar rota protegida -> /login
  if (!user && !isPublicRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return copyResponseCookies(
      supabaseResponse,
      NextResponse.redirect(loginUrl)
    );
  }

  // 2. Usuário já autenticado acessando /login ou /cadastro -> raiz (decide /hub, /dashboard ou /acesso-negado)
  if (user && isAuthPage) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return copyResponseCookies(
      supabaseResponse,
      NextResponse.redirect(homeUrl)
    );
  }

  // 3. Impede cache em histórico do navegador para rotas autenticadas (botão Voltar após logout)
  if (!isPublicRoute) {
    supabaseResponse.headers.set(
      "Cache-Control",
      "private, no-cache, no-store, max-age=0, must-revalidate"
    );
  }

  return supabaseResponse;
}
