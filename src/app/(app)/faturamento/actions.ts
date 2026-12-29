"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CHAVES_RECEITA } from "@/lib/categorias";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { paraDesfazer } from "@/lib/desfazer";
import { dataISO, dinheiro, erroAmigavel, id, primeiroErro, textoOpcional, type Resultado } from "@/lib/validacao";

const esquemaDia = z
  .object({
    id: id.optional(),
    data: dataISO("Data"),
    day_use: dinheiro("Day use"),
    cozinha_bar: dinheiro("Bar e restaurante"),
    taxa_servico: dinheiro("Taxa de serviço", { obrigatorio: false }),
    observacao: textoOpcional(500),
  })
  .refine((d) => d.taxa_servico <= d.cozinha_bar, { message: "A taxa de serviço não pode ser maior que a venda do bar e restaurante." });

export async function salvarDia(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin", "gerente", "operador");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) delete bruto.id;
  const d = esquemaDia.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };

  const { id: registro, ...valores } = d.data;
  const supabase = await criarCliente();
  const { data: gravado, error } = registro
    ? await supabase.from("faturamento_diario").update(valores).eq("id", registro).is("excluido_em", null).select("id")
    : await supabase.from("faturamento_diario").insert(valores).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!gravado?.length) return { ok: false, mensagem: "Você não tem permissão para alterar este lançamento." };

  revalidatePath("/faturamento");
  revalidatePath("/");
  return { ok: true, mensagem: registro ? "Dia atualizado." : "Dia lançado.", desfazer: await paraDesfazer(supabase, "faturamento_diario", [gravado[0].id]) };
}

export async function removerDia(form: FormData) {
  await exigir("admin", "gerente");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("faturamento_diario").update({ excluido_em: new Date().toISOString() }).eq("id", registro).is("excluido_em", null).select("id");
  revalidatePath("/faturamento");
  revalidatePath("/");
  if (!data?.length) return { mensagem: "Não foi possível excluir." };
  return { mensagem: "Lançamento excluído.", desfazer: await paraDesfazer(supabase, "faturamento_diario", [registro]) };
}

const esquemaReceita = z.object({
  id: id.optional(),
  data: dataISO("Data"),
  tipo: z.enum(CHAVES_RECEITA, { error: "Escolha o tipo" }),
  descricao: textoOpcional(200),
  valor: dinheiro("Valor", { minimo: 0.01 }),
});

export async function salvarReceita(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin", "gerente", "operador");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) delete bruto.id;
  const d = esquemaReceita.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };

  const { id: registro, ...valores } = d.data;
  const supabase = await criarCliente();
  const { data: gravado, error } = registro
    ? await supabase.from("outras_receitas").update(valores).eq("id", registro).is("excluido_em", null).select("id")
    : await supabase.from("outras_receitas").insert(valores).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!gravado?.length) return { ok: false, mensagem: "Você não tem permissão para alterar este lançamento." };

  revalidatePath("/faturamento");
  revalidatePath("/");
  return { ok: true, mensagem: "Receita salva.", desfazer: await paraDesfazer(supabase, "outras_receitas", [gravado[0].id]) };
}

export async function removerReceita(form: FormData) {
  await exigir("admin", "gerente");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("outras_receitas").update({ excluido_em: new Date().toISOString() }).eq("id", registro).is("excluido_em", null).select("id");
  revalidatePath("/faturamento");
  revalidatePath("/");
  if (!data?.length) return { mensagem: "Não foi possível excluir." };
  return { mensagem: "Lançamento excluído.", desfazer: await paraDesfazer(supabase, "outras_receitas", [registro]) };
}
