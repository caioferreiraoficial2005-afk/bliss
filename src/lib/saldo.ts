import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeISO } from "@/lib/formato";

export type Conta = { id: number; nome: string; tipo: "banco" | "especie"; ordem: number; ativa: boolean };
export type LinhaSaldo = { id: number; data: string; contaId: number; nome: string; valor: number; observacao: string | null };
export type Conferencia = {
  data: string;
  total: number;
  linhas: LinhaSaldo[];
  /** Contas ativas que não foram informadas neste dia. */
  faltando: Conta[];
  /** Comparação com a conferência anterior (vazio na primeira). */
  anterior?: {
    data: string; entrou: number; saiu: number; previsto: number; diferenca: number;
    /** Alguma conta ficou sem valor em um dos dois dias: a comparação não é confiável. */
    incompleta: boolean;
  };
};
export type ResumoSaldo = {
  contas: Conta[]; // todas (ativas primeiro, na ordem)
  ativas: Conta[];
  conferencias: Conferencia[]; // da mais nova para a mais antiga
  ultima: Conferencia | null;
  /** Último valor informado de cada conta ativa. */
  porConta: { conta: Conta; valor: number | null; data: string | null }[];
  hoje: { entrou: number; saiu: number; previsto: number } | null;
};

const n = (v: unknown) => Number(v ?? 0);

/**
 * Confere o dinheiro de verdade (bancos + caixa em espécie) com o que o sistema calcula.
 * Saldo informado num dia = como estava no FIM daquele dia.
 * Entre uma conferência e outra: entrou = faturamento líquido + outras receitas;
 * saiu = despesas e folha marcadas como pagas (pela data em que foram pagas).
 */
export async function resumoSaldo(supabase: SupabaseClient): Promise<ResumoSaldo> {
  const [{ data: c }, { data: s }] = await Promise.all([
    supabase.from("contas").select("id, nome, tipo, ordem, ativa").is("excluido_em", null).order("ordem").order("nome"),
    supabase.from("saldos").select("id, data, conta_id, conta, valor, observacao").is("excluido_em", null).not("conta_id", "is", null).order("data"),
  ]);
  const contas = ((c ?? []) as Conta[]).sort((a, b) => Number(b.ativa) - Number(a.ativa) || a.ordem - b.ordem);
  const ativas = contas.filter((x) => x.ativa);
  const nomeConta = new Map(contas.map((x) => [x.id, x.nome]));
  const linhas: LinhaSaldo[] = (s ?? []).map((x) => ({
    id: x.id, data: x.data, contaId: x.conta_id, nome: nomeConta.get(x.conta_id) ?? x.conta, valor: n(x.valor), observacao: x.observacao,
  }));
  const vazio = { contas, ativas, conferencias: [], ultima: null, hoje: null, porConta: ativas.map((conta) => ({ conta, valor: null, data: null })) };
  if (!linhas.length) return vazio;

  const desde = linhas[0].data;
  const [{ data: f }, { data: r }, { data: d }, { data: fo }] = await Promise.all([
    supabase.from("faturamento_diario").select("data, day_use, cozinha_bar, taxa_servico").is("excluido_em", null).gt("data", desde),
    supabase.from("outras_receitas").select("data, valor").is("excluido_em", null).gt("data", desde),
    supabase.from("despesas").select("pago_em, valor").is("excluido_em", null).gt("pago_em", desde),
    supabase.from("folha").select("pago_em, salario, hora_extra, outros").is("excluido_em", null).gt("pago_em", desde),
  ]);
  const entradas = [
    ...(f ?? []).map((x) => ({ dia: x.data as string, v: n(x.day_use) + n(x.cozinha_bar) - n(x.taxa_servico) })),
    ...(r ?? []).map((x) => ({ dia: x.data as string, v: n(x.valor) })),
  ];
  const saidas = [
    ...(d ?? []).map((x) => ({ dia: x.pago_em as string, v: n(x.valor) })),
    ...(fo ?? []).map((x) => ({ dia: x.pago_em as string, v: n(x.salario) + n(x.hora_extra) + n(x.outros) })),
  ];
  const entre = (l: { dia: string; v: number }[], de: string, ate: string) => l.filter((x) => x.dia > de && x.dia <= ate).reduce((a, x) => a + x.v, 0);

  const porDia = new Map<string, LinhaSaldo[]>();
  for (const l of linhas) porDia.set(l.data, [...(porDia.get(l.data) ?? []), l]);
  const ordemConta = new Map(contas.map((x, i) => [x.id, i]));
  const crescente: Conferencia[] = [...porDia].map(([data, l]) => ({
    data,
    linhas: l.sort((a, b) => (ordemConta.get(a.contaId) ?? 99) - (ordemConta.get(b.contaId) ?? 99)),
    total: l.reduce((a, x) => a + x.valor, 0),
    faltando: ativas.filter((a) => !l.some((x) => x.contaId === a.id)),
  }));
  crescente.forEach((cf, i) => {
    if (i === 0) return;
    const ant = crescente[i - 1];
    const entrou = entre(entradas, ant.data, cf.data);
    const saiu = entre(saidas, ant.data, cf.data);
    const previsto = ant.total + entrou - saiu;
    const mesmas = ant.linhas.length === cf.linhas.length && ant.linhas.every((x) => cf.linhas.some((y) => y.contaId === x.contaId));
    cf.anterior = { data: ant.data, entrou, saiu, previsto, diferenca: cf.total - previsto, incompleta: !mesmas || cf.faltando.length > 0 };
  });

  const ultima = crescente[crescente.length - 1];
  const hoje = hojeISO();
  const entrou = entre(entradas, ultima.data, hoje);
  const saiu = entre(saidas, ultima.data, hoje);
  const porConta = ativas.map((conta) => {
    const u = [...linhas].reverse().find((x) => x.contaId === conta.id);
    return { conta, valor: u ? u.valor : null, data: u ? u.data : null };
  });
  return { contas, ativas, conferencias: [...crescente].reverse(), ultima, porConta, hoje: { entrou, saiu, previsto: ultima.total + entrou - saiu } };
}
