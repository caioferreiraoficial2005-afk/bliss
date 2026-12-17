"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { erroSenha, gerarSenhaProvisoria } from "@/lib/senha";
import { erroAmigavel, primeiroErro, type Resultado } from "@/lib/validacao";

export type ResultadoSenha = { ok: boolean; mensagem: string; senha?: string; email?: string } | null;

const papel = z.enum(["admin", "gerente", "operador", "contador"], { error: "Escolha o papel" });

const esquema = z.object({
  id: z.uuid(),
  nome: z.string().trim().min(1, "Informe o nome").max(120),
  papel,
  ativo: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export async function salvarUsuario(_: Resultado, form: FormData): Promise<Resultado> {
  const s = await exigir("admin");
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };

  // O admin não pode se trancar para fora do sistema.
  if (d.data.id === s.id && (!d.data.ativo || d.data.papel !== "admin")) {
    return { ok: false, mensagem: "Você não pode desativar nem rebaixar a sua própria conta." };
  }

  const supabase = await criarCliente();
  const { id, ...valores } = d.data;
  const { data, error } = await supabase.from("perfis").update(valores).eq("id", id).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!data?.length) return { ok: false, mensagem: "Sem permissão." };
  revalidatePath("/usuarios");
  return { ok: true, mensagem: "Salvo." };
}

const novo = z.object({
  nome: z.string().trim().min(1, "Informe o nome").max(120),
  email: z.email("E-mail inválido").max(200),
  papel,
});

/** Cria o usuário já liberado, com senha provisória (ele troca no 1º acesso). */
export async function criarUsuario(_: ResultadoSenha, form: FormData): Promise<ResultadoSenha> {
  await exigir("admin");
  const d = novo.safeParse(Object.fromEntries(form));
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };

  const senha = gerarSenhaProvisoria();
  const supabase = await criarCliente();
  const { error } = await supabase.rpc("admin_criar_usuario", {
    p_email: d.data.email.toLowerCase(),
    p_nome: d.data.nome,
    p_papel: d.data.papel,
    p_senha: senha,
  });
  if (error) return { ok: false, mensagem: erroSenha(error.message) };
  revalidatePath("/usuarios");
  return { ok: true, mensagem: `Usuário ${d.data.nome} criado.`, senha, email: d.data.email.toLowerCase() };
}

/** Gera nova senha provisória para quem esqueceu. A pessoa sai de todos os aparelhos. */
export async function redefinirSenha(_: ResultadoSenha, form: FormData): Promise<ResultadoSenha> {
  await exigir("admin");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { ok: false, mensagem: "Usuário inválido." };
  const senha = gerarSenhaProvisoria();
  const supabase = await criarCliente();
  const { error } = await supabase.rpc("admin_redefinir_senha", { p_id: id.data, p_senha: senha });
  if (error) return { ok: false, mensagem: erroSenha(error.message) };
  revalidatePath("/usuarios");
  return { ok: true, mensagem: "Nova senha provisória gerada.", senha, email: String(form.get("email") ?? "") };
}

/** Apaga o 2FA de quem trocou/perdeu o celular. No próximo acesso ele cadastra de novo. */
export async function resetar2FA(_: ResultadoSenha, form: FormData): Promise<ResultadoSenha> {
  await exigir("admin");
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { ok: false, mensagem: "Usuário inválido." };
  const supabase = await criarCliente();
  const { error } = await supabase.rpc("admin_resetar_2fa", { p_id: id.data });
  if (error) return { ok: false, mensagem: erroSenha(error.message) };
  revalidatePath("/usuarios");
  return { ok: true, mensagem: "2FA resetado. No próximo acesso a pessoa cadastra o celular de novo." };
}

/** Liga/desliga a exigência de 2FA para admin, gerente e contador. */
export async function definir2FA(form: FormData) {
  await exigir("admin");
  const exigirAgora = form.get("exigir") === "true";
  const supabase = await criarCliente();
  await supabase.rpc("admin_definir_2fa", { p_exigir: exigirAgora });
  revalidatePath("/", "layout");
}
