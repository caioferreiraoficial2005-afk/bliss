import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { criarCliente } from "@/lib/supabase/server";

export type Papel = "admin" | "gerente" | "operador" | "contador";

export const NOME_PAPEL: Record<Papel, string> = {
  admin: "Administrador",
  gerente: "Gerente",
  operador: "Caixa",
  contador: "Contador",
};

/** Papéis que entram com 2FA QUANDO o admin liga a exigência (o banco também confere). */
export const PAPEIS_2FA: Papel[] = ["admin", "gerente", "contador"];

export type Sessao = {
  id: string;
  email: string;
  nome: string;
  papel: Papel;
  nivel: "aal1" | "aal2";
  temFator: boolean;
  trocarSenha: boolean;
  /** true se o 2FA está ligado no sistema E o papel desta pessoa precisa dele */
  precisa2FA: boolean;
  exige2FA: boolean;
};

/** Lê a sessão validando no servidor de autenticação (getUser), não só o cookie. */
export const lerSessao = cache(async (): Promise<Sessao | null> => {
  const supabase = await criarCliente();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;

  const [{ data: perfil }, { data: aal }, { data: exige }] = await Promise.all([
    supabase.from("perfis").select("nome, papel, ativo, trocar_senha").eq("id", u.user.id).maybeSingle(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.rpc("config_exige_2fa"),
  ]);
  if (!perfil || !perfil.ativo) return null;

  return {
    id: u.user.id,
    email: u.user.email ?? "",
    nome: perfil.nome,
    papel: perfil.papel as Papel,
    nivel: (aal?.currentLevel ?? "aal1") as "aal1" | "aal2",
    temFator: aal?.nextLevel === "aal2",
    trocarSenha: Boolean(perfil.trocar_senha),
    exige2FA: Boolean(exige),
    precisa2FA: Boolean(exige) && PAPEIS_2FA.includes(perfil.papel as Papel),
  };
});

/**
 * Garante sessão válida, 2FA quando o papel exige e (opcionalmente) um dos papéis.
 * Use no topo de toda página e de toda server action.
 */
export async function exigir(...papeis: Papel[]): Promise<Sessao> {
  const s = await lerSessao();
  if (!s) redirect("/login?bloqueado=1");
  // Quem cadastrou o celular confirma o código; quem precisa (2FA ligado) e não cadastrou, cadastra.
  if ((s.precisa2FA || s.temFator) && s.nivel !== "aal2") redirect("/2fa");
  if (s.trocarSenha) redirect("/trocar-senha"); // senha provisória: troca antes de qualquer coisa
  if (papeis.length && !papeis.includes(s.papel)) redirect("/?sem-permissao=1");
  return s;
}
