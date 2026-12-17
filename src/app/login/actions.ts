"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { criarCliente } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/validacao";

const esquema = z.object({
  email: z.email("E-mail inválido").max(200),
  senha: z.string().min(1, "Informe a senha").max(200),
  voltar: z.string().optional(),
});

/** Só aceita voltar para caminho interno (evita redirecionar para site falso). */
function destinoSeguro(v?: string) {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : "/";
}

export async function entrar(_: Resultado, form: FormData): Promise<Resultado> {
  const dados = esquema.safeParse(Object.fromEntries(form));
  if (!dados.success) return { ok: false, mensagem: dados.error.issues[0].message };

  const supabase = await criarCliente();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: dados.data.email.toLowerCase(),
    password: dados.data.senha,
  });
  // Mesma mensagem para e-mail inexistente e senha errada: não revela quem tem conta.
  if (error || !data.user) {
    if (error?.status === 429) return { ok: false, mensagem: "Muitas tentativas. Espere alguns minutos e tente de novo." };
    return { ok: false, mensagem: "E-mail ou senha incorretos." };
  }

  const { data: perfil } = await supabase.from("perfis").select("ativo").eq("id", data.user.id).maybeSingle();
  if (!perfil?.ativo) {
    await supabase.auth.signOut();
    return { ok: false, mensagem: "Sua conta ainda não foi liberada pelo administrador." };
  }

  redirect(`/2fa?voltar=${encodeURIComponent(destinoSeguro(dados.data.voltar))}`);
}

export async function sair() {
  const supabase = await criarCliente();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function sairDeTodos() {
  const supabase = await criarCliente();
  await supabase.auth.signOut({ scope: "global" }); // derruba a sessão em todos os aparelhos
  redirect("/login?saiu-de-todos=1");
}
