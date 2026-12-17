import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Roda antes de toda página:
 *  1. Gera a política de segurança (CSP) com nonce — bloqueia script injetado.
 *  2. Renova a sessão do Supabase e manda para /login quem não está logado.
 *  3. Derruba a sessão depois de 2h sem uso.
 */
const PUBLICAS = ["/login"];
const INATIVIDADE_MAX_MS = 2 * 60 * 60 * 1000;
const COOKIE_ATIVIDADE = "bliss_atividade";

function politicaSeguranca(nonce: string) {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", // gráficos usam style inline; não executa código
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = politicaSeguranca(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (lista) => {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // getClaims valida a assinatura do token (não confia só no cookie).
  const { data } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims?.sub);
  const caminho = request.nextUrl.pathname;
  const publica = PUBLICAS.some((p) => caminho === p || caminho.startsWith(`${p}/`));

  const redirecionar = (destino: string, busca = "") => {
    const url = request.nextUrl.clone();
    url.pathname = destino;
    url.search = busca;
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c)); // leva junto os cookies de sessão renovados
    r.headers.set("Content-Security-Policy", csp);
    return r;
  };

  if (logado) {
    const ultima = Number(request.cookies.get(COOKIE_ATIVIDADE)?.value ?? Date.now());
    if (!Number.isFinite(ultima) || Date.now() - ultima > INATIVIDADE_MAX_MS) {
      await supabase.auth.signOut({ scope: "local" }); // apaga os cookies de sessão em `response`
      const r = redirecionar("/login", "?expirou=1");
      r.cookies.delete(COOKIE_ATIVIDADE);
      return r;
    }
    response.cookies.set(COOKIE_ATIVIDADE, String(Date.now()), {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24,
    });
    // Não mandamos /login → / aqui: o token pode estar "válido" mas a sessão revogada
    // (senha redefinida, conta bloqueada). Quem decide é o servidor, com getUser().
  } else if (!publica) {
    const voltar = caminho !== "/" ? `?voltar=${encodeURIComponent(caminho)}` : "";
    return redirecionar("/login", voltar);
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // imagens públicas (logo, fundo do login) passam direto; todo o resto exige sessão
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
