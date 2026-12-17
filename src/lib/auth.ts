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

/** Papéis que só entram com 2FA (o banco também exige — isto aqui é só para guiar a tela). */
export const EXIGE_2FA: Papel[] = ["admin", "gerente", "contador"];

export type Sessao = {
  id: string;
  email: string;
  nome: string;
  papel: Papel;
  nivel: "aal1" | "aal2";
  temFator: boolean;
  trocarSenha: boolean;
};

/** Lê a sessão validando no servidor de autenticação (getUser), não só o cookie. */
export const lerSessao = cache(async (): Promise<Sessao | null> => {
  const supabase = await criarCliente();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;

  const [{ data: perfil }, { data: aal }] = await Promise.all([
    supabase.from("perfis").select("nome, papel, ativo, trocar_senha").eq("id", u.user.id).maybeSingle(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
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
  };
});

/**
 * Garante sessão válida, 2FA quando o papel exige e (opcionalmente) um dos papéis.
 * Use no topo de toda página e de toda server action.
 */
export async function exigir(...papeis: Papel[]): Promise<Sessao> {
  const s = await lerSessao();
  if (!s) redirect("/login?bloqueado=1");
  if (EXIGE_2FA.includes(s.papel) && s.nivel !== "aal2") redirect("/2fa");
  if (s.trocarSenha) redirect("/trocar-senha"); // senha provisória: troca antes de qualquer coisa
  if (papeis.length && !papeis.includes(s.papel)) redirect("/?sem-permissao=1");
  return s;
}
