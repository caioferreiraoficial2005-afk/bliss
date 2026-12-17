"use server";

import { redirect } from "next/navigation";
import { EXIGE_2FA, lerSessao } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { erroSenha } from "@/lib/senha";
import { primeiroErro, senhaNova, type Resultado } from "@/lib/validacao";

/** Grava a nova senha, tira a marca de "provisória" e derruba as outras sessões. */
async function gravar(form: FormData, exigirAtual: boolean): Promise<Resultado> {
  const s = await lerSessao();
  if (!s) redirect("/login");
  if (EXIGE_2FA.includes(s.papel) && s.nivel !== "aal2") redirect("/2fa");

  const d = senhaNova.safeParse({ nova: form.get("nova"), confirmacao: form.get("confirmacao") });
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const usuarioEmail = s.email.split("@")[0].toLowerCase();
  if (usuarioEmail.length >= 4 && d.data.nova.toLowerCase().includes(usuarioEmail)) {
    return { ok: false, mensagem: "A senha não pode conter o seu e-mail." };
  }

  const supabase = await criarCliente();
  if (exigirAtual) {
    const atual = String(form.get("atual") ?? "");
    const { data: confere, error: errConf } = await supabase.rpc("conferir_minha_senha", { p_senha: atual });
    if (errConf) return { ok: false, mensagem: erroSenha(errConf.message) };
    if (!confere) return { ok: false, mensagem: "A senha atual está incorreta." };
  }
  const { data: igual } = await supabase.rpc("conferir_minha_senha", { p_senha: d.data.nova });
  if (igual) return { ok: false, mensagem: "A nova senha precisa ser diferente da atual." };

  const { error } = await supabase.auth.updateUser({ password: d.data.nova });
  if (error) return { ok: false, mensagem: erroSenha(error.message) };

  await supabase.rpc("confirmar_troca_senha");
  await supabase.auth.signOut({ scope: "others" }); // quem estiver logado em outro aparelho sai
  return { ok: true, mensagem: "Senha trocada com sucesso." };
}

/** 1º acesso / senha redefinida pelo admin. */
export async function trocarProvisoria(_: Resultado, form: FormData): Promise<Resultado> {
  const r = await gravar(form, false);
  if (r?.ok) redirect("/conta?senha-trocada=1");
  return r;
}

/** Tela "Minha conta": pede a senha atual. */
export async function trocarMinhaSenha(_: Resultado, form: FormData): Promise<Resultado> {
  return gravar(form, true);
}
