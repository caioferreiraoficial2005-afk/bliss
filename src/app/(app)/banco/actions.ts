"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { paraDesfazer } from "@/lib/desfazer";
import { dataISO, erroAmigavel, id, numeroBR, primeiroErro, type Resultado } from "@/lib/validacao";

/**
 * Grava o saldo de cada conta num dia. Campos "valor_<id da conta>".
 * Em branco = não mexe naquela conta. Se a conta já tinha saldo naquele dia, atualiza (não duplica).
 */
export async function salvarSaldos(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin");
  const data = dataISO("Data").safeParse(form.get("data"));
  if (!data.success) return { ok: false, mensagem: "Informe o dia do saldo." };
  const observacao = String(form.get("observacao") ?? "").trim().slice(0, 200) || null;

  const supabase = await criarCliente();
  const { data: contas } = await supabase.from("contas").select("id, nome").is("excluido_em", null).eq("ativa", true);
  const linhas: { conta: { id: number; nome: string }; valor: number }[] = [];
  for (const conta of contas ?? []) {
    const v = numeroBR(form.get(`valor_${conta.id}`));
    if (v === null) continue;
    if (Number.isNaN(v) || Math.abs(v) >= 100000000) return { ok: false, mensagem: `Valor inválido em ${conta.nome}.` };
    linhas.push({ conta, valor: Math.round(v * 100) / 100 });
  }
  if (!linhas.length) return { ok: false, mensagem: "Preencha o saldo de pelo menos uma conta." };

  const { data: existentes } = await supabase.from("saldos").select("id, conta_id").eq("data", data.data).is("excluido_em", null);
  const ids: number[] = [];
  for (const l of linhas) {
    const ja = (existentes ?? []).find((e) => e.conta_id === l.conta.id);
    const { data: g, error } = ja
      ? await supabase.from("saldos").update({ valor: l.valor, observacao, conta: l.conta.nome }).eq("id", ja.id).select("id")
      : await supabase.from("saldos").insert({ data: data.data, conta_id: l.conta.id, conta: l.conta.nome, valor: l.valor, observacao }).select("id");
    if (error) return { ok: false, mensagem: erroAmigavel(error) };
    if (g?.[0]) ids.push(g[0].id);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: `Saldo salvo (${linhas.length} ${linhas.length === 1 ? "conta" : "contas"}).`, desfazer: await paraDesfazer(supabase, "saldos", ids) };
}

export async function removerSaldo(form: FormData) {
  await exigir("admin");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("saldos").update({ excluido_em: new Date().toISOString() }).eq("id", registro).is("excluido_em", null).select("id");
  revalidatePath("/", "layout");
  if (!data?.length) return { mensagem: "Não foi possível excluir." };
  return { mensagem: "Saldo excluído.", desfazer: await paraDesfazer(supabase, "saldos", [registro]) };
}

// ---------------------------------------------------------------- contas (bancos e caixa)
const esquemaConta = z.object({
  id: id.optional(),
  nome: z.string().trim().min(1, "Informe o nome da conta").max(60).transform((v) => v.replace(/\s+/g, " ")),
  tipo: z.enum(["banco", "especie"]),
  ativa: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export async function salvarConta(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin");
  const bruto = Object.fromEntries(form);
  if (!bruto.id) { delete bruto.id; bruto.ativa = "true"; }
  const d = esquemaConta.safeParse(bruto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };
  const { id: registro, nome, tipo, ativa } = d.data;
  const supabase = await criarCliente();
  let resultado;
  if (registro) {
    resultado = await supabase.from("contas").update({ nome, tipo, ativa }).eq("id", registro).is("excluido_em", null).select("id");
  } else {
    const { data: ult } = await supabase.from("contas").select("ordem").order("ordem", { ascending: false }).limit(1);
    resultado = await supabase.from("contas").insert({ nome, tipo, ativa: true, ordem: (ult?.[0]?.ordem ?? 0) + 1 }).select("id");
  }
  if (resultado.error) return { ok: false, mensagem: resultado.error.code === "23505" ? "Já existe uma conta com esse nome." : erroAmigavel(resultado.error) };
  if (!resultado.data?.length) return { ok: false, mensagem: "Você não tem permissão para isso." };
  revalidatePath("/", "layout");
  return { ok: true, mensagem: registro ? "Conta atualizada." : "Conta criada.", desfazer: await paraDesfazer(supabase, "contas", [resultado.data[0].id]) };
}
