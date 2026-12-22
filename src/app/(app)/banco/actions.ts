"use server";

import { revalidatePath } from "next/cache";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { paraDesfazer } from "@/lib/desfazer";
import { dataISO, erroAmigavel, id, numeroBR, type Resultado } from "@/lib/validacao";

/** Converte o valor digitado; vazio = não informado. */
function valorBR(v: FormDataEntryValue | null): number | null | "erro" {
  const num = numeroBR(v);
  if (num === null) return null;
  return Number.isFinite(num) && Math.abs(num) < 100000000 ? Math.round(num * 100) / 100 : "erro";
}

/**
 * Grava o saldo de cada conta num dia. Campos "conta_N" + "valor_N".
 * Se a conta já tinha saldo naquele dia, atualiza (não duplica).
 */
export async function salvarSaldos(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin");
  const data = dataISO("Data").safeParse(form.get("data"));
  if (!data.success) return { ok: false, mensagem: "Informe a data do saldo." };
  const observacao = String(form.get("observacao") ?? "").trim().slice(0, 200) || null;

  const linhas: { conta: string; valor: number }[] = [];
  for (const [k, v] of form.entries()) {
    const m = /^conta_(\d+)$/.exec(k);
    if (!m) continue;
    const conta = String(v).trim().replace(/\s+/g, " ").slice(0, 60);
    const valor = valorBR(form.get(`valor_${m[1]}`));
    if (valor === "erro") return { ok: false, mensagem: `Valor inválido em "${conta || "conta"}".` };
    if (valor === null) continue;
    if (!conta) return { ok: false, mensagem: "Dê um nome para a conta (ex.: Banco do Brasil, Caixa)." };
    linhas.push({ conta, valor });
  }
  if (!linhas.length) return { ok: false, mensagem: "Preencha o saldo de pelo menos uma conta." };

  const supabase = await criarCliente();
  const { data: existentes } = await supabase.from("saldos").select("id, conta").eq("data", data.data).is("excluido_em", null);
  const ids: number[] = [];
  for (const l of linhas) {
    const ja = (existentes ?? []).find((e) => e.conta.toLowerCase() === l.conta.toLowerCase());
    const { data: g, error } = ja
      ? await supabase.from("saldos").update({ valor: l.valor, observacao }).eq("id", ja.id).select("id")
      : await supabase.from("saldos").insert({ data: data.data, conta: l.conta, valor: l.valor, observacao }).select("id");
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

