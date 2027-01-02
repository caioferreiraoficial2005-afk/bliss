"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { hojeISO } from "@/lib/formato";
import { paraDesfazer } from "@/lib/desfazer";
import { dataISO, dinheiro, erroAmigavel, id, primeiroErro, textoOpcional, type Resultado } from "@/lib/validacao";
import { mesAnterior, trabalhaNoMes } from "@/lib/equipe";

const mesValido = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido");

const esquemaFunc = z.object({
  id: id.optional(),
  nome: z.string().trim().min(1, "Informe o nome").max(120),
  setor: textoOpcional(60),
  funcao: textoOpcional(60),
  salario_base: dinheiro("Salário", { obrigatorio: false }),
  ativo: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  data_admissao: z.preprocess((v) => (v ? v : null), dataISO("Admissão").nullable()),
  data_saida: z.preprocess((v) => (v ? v : null), dataISO("Saída").nullable()),
}).refine((d) => !d.data_saida || !d.data_admissao || d.data_saida >= d.data_admissao, {
  message: "A data de saída não pode ser antes da admissão.", path: ["data_saida"],
});

export async function salvarFuncionario(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) delete bruto.id;
  const d = esquemaFunc.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const { id: registro, ...valores } = d.data;
  // Com data de saída, a pessoa sai da equipe atual (o histórico dos meses em que trabalhou continua igual).
  if (valores.data_saida) valores.ativo = false;
  const supabase = await criarCliente();
  const { data: gravado, error } = registro
    ? await supabase.from("funcionarios").update(valores).eq("id", registro).select("id")
    : await supabase.from("funcionarios").insert(valores).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!gravado?.length) return { ok: false, mensagem: "Sem permissão." };
  revalidatePath("/folha");
  return { ok: true, mensagem: "Funcionário salvo.", desfazer: await paraDesfazer(supabase, "funcionarios", [gravado[0].id]) };
}

const esquemaLanc = z.object({
  id: id.optional(),
  competencia: mesValido,
  funcionario_id: id,
  descricao: textoOpcional(120),
  salario: dinheiro("Salário"),
  hora_extra: dinheiro("Hora extra", { obrigatorio: false }),
  outros: dinheiro("Gratificação", { obrigatorio: false }),
  diarias: dinheiro("Diárias", { obrigatorio: false }),
  desconto_alimentacao: dinheiro("Desconto de alimentação", { obrigatorio: false }),
  desconto_outros: dinheiro("Descontos diversos", { obrigatorio: false }),
  observacao: textoOpcional(300),
  paga: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
}).refine((d) => d.salario + d.hora_extra + d.outros + d.diarias - d.desconto_alimentacao - d.desconto_outros >= 0, {
  message: "Os descontos estão maiores que o valor a receber.", path: ["desconto_outros"],
});

export async function salvarLancamento(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) delete bruto.id;
  const d = esquemaLanc.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const { id: registro, competencia, paga, ...valores } = d.data;
  const supabase = await criarCliente();
  // Pago: mantém a data em que já estava pago; se acabou de marcar, vale hoje.
  let pagoEm: string | null = null;
  if (paga) {
    const atual = registro ? (await supabase.from("folha").select("pago_em").eq("id", registro).maybeSingle()).data?.pago_em : null;
    pagoEm = atual ?? hojeISO();
  }
  const linha = { ...valores, competencia: `${competencia}-01`, pago_em: pagoEm };
  const { data: gravado, error } = registro
    ? await supabase.from("folha").update(linha).eq("id", registro).is("excluido_em", null).select("id")
    : await supabase.from("folha").insert(linha).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!gravado?.length) return { ok: false, mensagem: "Sem permissão." };
  revalidatePath("/folha");
  revalidatePath("/");
  return { ok: true, mensagem: "Lançamento salvo.", desfazer: await paraDesfazer(supabase, "folha", [gravado[0].id]) };
}

export async function removerLancamento(form: FormData) {
  await exigir("admin");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("folha").update({ excluido_em: new Date().toISOString() }).eq("id", registro).is("excluido_em", null).select("id");
  revalidatePath("/folha");
  revalidatePath("/");
  if (!data?.length) return { mensagem: "Não foi possível excluir." };
  return { mensagem: "Lançamento excluído.", desfazer: await paraDesfazer(supabase, "folha", [registro]) };
}

/** Marca como paga toda a folha do mês que ainda estava a pagar (dá para desfazer). */
export async function pagarFolhaDoMes(form: FormData) {
  await exigir("admin");
  const mes = mesValido.parse(form.get("mes"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("folha").update({ pago_em: hojeISO() }).eq("competencia", `${mes}-01`).is("excluido_em", null).is("pago_em", null).select("id");
  revalidatePath("/", "layout");
  if (!data?.length) return { mensagem: "Nada a pagar nesta folha." };
  return { mensagem: `Folha marcada como paga (${data.length} pessoas).`, desfazer: await paraDesfazer(supabase, "folha", data.map((x) => x.id)) };
}

/** Cria a folha do mês com todos os funcionários ativos e seu salário-base (dá pra ajustar depois). */
/**
 * Monta a folha de um mês vazio, só com quem trabalhou naquele mês (pelas datas de admissão e saída).
 * modo "anterior": copia o salário de cada linha do mês anterior (hora extra e outros começam zerados).
 * modo "base": usa o salário-base cadastrado na equipe.
 * Quem entrou depois e não estava no mês anterior entra pelo salário-base.
 */
export async function gerarFolha(form: FormData) {
  await exigir("admin");
  const mes = mesValido.parse(form.get("mes"));
  const modo = form.get("modo") === "base" ? "base" : "anterior";
  const supabase = await criarCliente();
  const { count } = await supabase.from("folha").select("id", { count: "exact", head: true }).eq("competencia", `${mes}-01`).is("excluido_em", null);
  if ((count ?? 0) > 0) return { mensagem: "Esta folha já tem lançamentos." };

  const { data: equipe } = await supabase.from("funcionarios").select("id, setor, funcao, salario_base, ativo, data_admissao, data_saida").is("excluido_em", null);
  const doMes = (equipe ?? []).filter((f) => trabalhaNoMes(f, mes));
  const linhas: { competencia: string; funcionario_id: number; descricao: string | null; salario: number }[] = [];
  const comLinhaAnterior = new Set<number>();
  if (modo === "anterior") {
    const { data: ant } = await supabase.from("folha").select("funcionario_id, descricao, salario").eq("competencia", `${mesAnterior(mes)}-01`).is("excluido_em", null).order("id");
    for (const l of ant ?? []) {
      if (!doMes.some((f) => f.id === l.funcionario_id)) continue; // saiu: não entra no mês novo
      linhas.push({ competencia: `${mes}-01`, funcionario_id: l.funcionario_id, descricao: l.descricao, salario: Number(l.salario) });
      comLinhaAnterior.add(l.funcionario_id);
    }
  }
  for (const f of doMes) {
    if (comLinhaAnterior.has(f.id) || !(Number(f.salario_base) > 0)) continue;
    linhas.push({ competencia: `${mes}-01`, funcionario_id: f.id, descricao: [f.setor, f.funcao].filter(Boolean).join(" · ") || null, salario: Number(f.salario_base) });
  }
  if (!linhas.length) return { mensagem: "Ninguém para lançar neste mês." };
  const { data: g, error } = await supabase.from("folha").insert(linhas).select("id"); // entram como "a pagar"
  revalidatePath("/folha");
  revalidatePath("/");
  if (error) return { mensagem: "Não foi possível montar a folha." };
  return { mensagem: `Folha montada com ${linhas.length} lançamentos. Confira os valores.`, desfazer: await paraDesfazer(supabase, "folha", (g ?? []).map((x) => x.id)) };
}
