"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { paraDesfazer } from "@/lib/desfazer";
import { GRUPOS, UNIDADES } from "@/lib/categorias";
import { dataISO, erroAmigavel, id, numeroBR, primeiroErro, textoOpcional, type Resultado } from "@/lib/validacao";

const mesValido = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido");

const numOpcional = (rotulo: string) =>
  z.preprocess(numeroBR, z.number({ error: `${rotulo}: número inválido` }).min(0, `${rotulo} não pode ser negativo`).max(9999999).nullable());

function revalidar() {
  revalidatePath("/estoque");
}

// ---------------------------------------------------------------- produtos
const esquemaProduto = z.object({
  id: id.optional(),
  nome: z.string().trim().min(1, "Informe o nome do produto").max(80).transform((v) => v.replace(/\s+/g, " ")),
  grupo: z.enum(GRUPOS),
  unidade: z.enum(UNIDADES),
  preco_venda: numOpcional("Preço de venda"),
  ativo: z.preprocess((v) => v === undefined ? true : v === "on" || v === "true", z.boolean()),
});

export async function salvarProduto(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin", "gerente");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) delete bruto.id;
  if (bruto.id && !form.has("ativo")) bruto.ativo = "false";
  const d = esquemaProduto.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const { id: registro, ...valores } = d.data;
  const supabase = await criarCliente();
  const { data: g, error } = registro
    ? await supabase.from("produtos").update(valores).eq("id", registro).is("excluido_em", null).select("id")
    : await supabase.from("produtos").insert(valores).select("id");
  if (error) return { ok: false, mensagem: error.code === "23505" ? "Já existe um produto com esse nome." : erroAmigavel(error) };
  if (!g?.length) return { ok: false, mensagem: "Você não tem permissão para isso." };
  revalidar();
  return { ok: true, mensagem: registro ? "Produto atualizado." : "Produto cadastrado.", desfazer: await paraDesfazer(supabase, "produtos", [g[0].id]) };
}

// ---------------------------------------------------------------- entrada (compra)
const esquemaEntrada = z
  .object({
    produto_id: id,
    data: dataISO("Data"),
    quantidade: z.preprocess(numeroBR, z.number({ error: "Informe a quantidade" }).positive("A quantidade tem que ser maior que zero").max(999999)),
    valor_unitario: numOpcional("Valor de cada"),
    valor_total: numOpcional("Valor total"),
    observacao: textoOpcional(200),
  });

export async function lancarEntrada(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin", "gerente");
  const d = esquemaEntrada.safeParse(Object.fromEntries(form));
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const { valor_total, valor_unitario, ...resto } = d.data;
  // Aceita o valor de cada unidade OU o total da compra (divide pela quantidade).
  const vu = valor_unitario ?? (valor_total !== null ? Math.round((valor_total / resto.quantidade) * 100) / 100 : null);
  const supabase = await criarCliente();
  const { data: g, error } = await supabase
    .from("estoque_movimentos")
    .insert({ ...resto, tipo: "entrada", valor_unitario: vu, competencia: `${resto.data.slice(0, 7)}-01` })
    .select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  revalidar();
  return { ok: true, mensagem: "Compra lançada no estoque.", desfazer: await paraDesfazer(supabase, "estoque_movimentos", [g![0].id]) };
}

export async function removerMovimento(form: FormData) {
  await exigir("admin", "gerente");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("estoque_movimentos").update({ excluido_em: new Date().toISOString() }).eq("id", registro).is("excluido_em", null).select("id");
  revalidar();
  if (!data?.length) return { mensagem: "Não foi possível excluir." };
  return { mensagem: "Lançamento excluído.", desfazer: await paraDesfazer(supabase, "estoque_movimentos", [registro]) };
}

// ---------------------------------------------------------------- saídas do mês (contagem)
/**
 * Grava de uma vez as saídas do mês: campos qtd_<produto> e preco_<produto>.
 * Uma saída por produto por mês: se já existe, atualiza; se zerou, tira.
 */
export async function salvarSaidas(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin", "gerente");
  const mes = mesValido.safeParse(form.get("mes"));
  if (!mes.success) return { ok: false, mensagem: "Mês inválido." };
  const competencia = `${mes.data}-01`;

  const pedidos: { produto: number; qtd: number | null; preco: number | null }[] = [];
  for (const k of form.keys()) {
    const m = /^qtd_(\d+)$/.exec(k);
    if (!m) continue;
    const qtd = numeroBR(form.get(k));
    const preco = numeroBR(form.get(`preco_${m[1]}`));
    if (Number.isNaN(qtd) || (qtd !== null && (qtd < 0 || qtd > 999999))) return { ok: false, mensagem: "Alguma quantidade está inválida." };
    if (Number.isNaN(preco) || (preco !== null && preco < 0)) return { ok: false, mensagem: "Algum preço está inválido." };
    pedidos.push({ produto: Number(m[1]), qtd, preco });
  }

  const supabase = await criarCliente();
  const { data: atuais } = await supabase
    .from("estoque_movimentos")
    .select("id, produto_id, quantidade, valor_unitario")
    .eq("competencia", competencia).eq("tipo", "saida").is("excluido_em", null);
  const ids: number[] = [];
  for (const p of pedidos) {
    const ja = (atuais ?? []).find((a) => a.produto_id === p.produto);
    if (!p.qtd) {
      if (ja) {
        const { error } = await supabase.from("estoque_movimentos").update({ excluido_em: new Date().toISOString() }).eq("id", ja.id);
        if (error) return { ok: false, mensagem: erroAmigavel(error) };
        ids.push(ja.id);
      }
      continue;
    }
    if (ja) {
      if (Number(ja.quantidade) === p.qtd && (ja.valor_unitario === null ? p.preco === null : Number(ja.valor_unitario) === p.preco)) continue;
      const { error } = await supabase.from("estoque_movimentos").update({ quantidade: p.qtd, valor_unitario: p.preco }).eq("id", ja.id);
      if (error) return { ok: false, mensagem: erroAmigavel(error) };
      ids.push(ja.id);
    } else {
      const { data: g, error } = await supabase
        .from("estoque_movimentos")
        .insert({ produto_id: p.produto, competencia, tipo: "saida", quantidade: p.qtd, valor_unitario: p.preco })
        .select("id");
      if (error) return { ok: false, mensagem: erroAmigavel(error) };
      ids.push(g![0].id);
    }
  }
  revalidar();
  if (!ids.length) return { ok: true, mensagem: "Nada mudou." };
  return { ok: true, mensagem: `Saídas do mês salvas (${ids.length} ${ids.length === 1 ? "produto" : "produtos"}).`, desfazer: await paraDesfazer(supabase, "estoque_movimentos", ids) };
}
