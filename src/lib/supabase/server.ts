import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/**
 * Cliente do Supabase que roda SÓ no servidor, com a sessão do usuário logado.
 * Toda consulta passa pelo RLS do banco — o app nunca usa chave de administrador.
 */
export async function criarCliente() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado de um Server Component: quem renova o cookie é o proxy.
        }
      },
    },
  });
}
