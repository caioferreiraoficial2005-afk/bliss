"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { dinheiro, erroAmigavel, id, primeiroErro, textoOpcional, type Resultado } from "@/lib/validacao";

const mesValido = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido");

const esquemaFunc = z.object({
  id: id.optional(),
  nome: z.string().trim().min(1, "Informe o nome").max(120),
  setor: textoOpcional(60),
  funcao: textoOpcional(60),
  salario_base: dinheiro("Salário", { obrigatorio: false }),
  ativo: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export async function salvarFuncionario(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) delete bruto.id;
  const d = esquemaFunc.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const { id: registro, ...valores } = d.data;
  const supabase = await criarCliente();
  const { data: gravado, error } = registro
    ? await supabase.from("funcionarios").update(valores).eq("id", registro).select("id")
    : await supabase.from("funcionarios").insert(valores).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!gravado?.length) return { ok: false, mensagem: "Sem permissão." };
  revalidatePath("/folha");
  return { ok: true, mensagem: "Funcionário salvo." };
}

const esquemaLanc = z.object({
  id: id.optional(),
  competencia: mesValido,
  funcionario_id: id,
  descricao: textoOpcional(120),
  salario: dinheiro("Salário"),
  hora_extra: dinheiro("Hora extra", { obrigatorio: false }),
  outros: dinheiro("Outros", { obrigatorio: false }),
});

export async function salvarLancamento(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) delete bruto.id;
  const d = esquemaLanc.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const { id: registro, competencia, ...valores } = d.data;
  const linha = { ...valores, competencia: `${competencia}-01` };
  const supabase = await criarCliente();
  const { data: gravado, error } = registro
    ? await supabase.from("folha").update(linha).eq("id", registro).is("excluido_em", null).select("id")
    : await supabase.from("folha").insert(linha).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!gravado?.length) return { ok: false, mensagem: "Sem permissão." };
  revalidatePath("/folha");
  revalidatePath("/");
  return { ok: true, mensagem: "Lançamento salvo." };
}

export async function removerLancamento(form: FormData) {
  await exigir("admin");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  await supabase.from("folha").update({ excluido_em: new Date().toISOString() }).eq("id", registro);
  revalidatePath("/folha");
  revalidatePath("/");
}

/** Cria a folha do mês com todos os funcionários ativos e seu salário-base (dá pra ajustar depois). */
export async function gerarFolha(form: FormData) {
  await exigir("admin");
  const mes = mesValido.parse(form.get("mes"));
  const supabase = await criarCliente();
  const { count } = await supabase.from("folha").select("id", { count: "exact", head: true }).eq("competencia", `${mes}-01`).is("excluido_em", null);
  if ((count ?? 0) > 0) return;
  const { data: ativos } = await supabase.from("funcionarios").select("id, setor, funcao, salario_base").eq("ativo", true).is("excluido_em", null);
  const linhas = (ativos ?? [])
    .filter((f) => Number(f.salario_base) > 0)
    .map((f) => ({
      competencia: `${mes}-01`,
      funcionario_id: f.id,
      descricao: [f.setor, f.funcao].filter(Boolean).join(" · ") || null,
      salario: f.salario_base,
    }));
  if (linhas.length) await supabase.from("folha").insert(linhas);
  revalidatePath("/folha");
  revalidatePath("/");
}
