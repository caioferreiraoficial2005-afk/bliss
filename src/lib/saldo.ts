import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeISO } from "@/lib/formato";

export type LinhaSaldo = { id: number; data: string; conta: string; valor: number; observacao: string | null };
export type Conferencia = {
  data: string;
  total: number;
  contas: LinhaSaldo[];
  /** Comparação com a conferência anterior (vazio na primeira). */
  anterior?: { data: string; entrou: number; saiu: number; previsto: number; diferenca: number };
};
export type ResumoSaldo = {
  conferencias: Conferencia[]; // da mais nova para a mais antiga
  ultima: Conferencia | null;
  hoje: { entrou: number; saiu: number; previsto: number } | null;
};

const n = (v: unknown) => Number(v ?? 0);

/**
 * Confere o dinheiro de verdade (banco + caixa) com o que o sistema calcula.
 * Saldo informado num dia = como estava no FIM daquele dia.
 * Entre uma conferência e outra: entrou = faturamento líquido + outras receitas;
 * saiu = despesas e folha marcadas como pagas (pela data em que foram pagas).
 */
export async function resumoSaldo(supabase: SupabaseClient): Promise<ResumoSaldo> {
  const { data: s } = await supabase.from("saldos").select("id, data, conta, valor, observacao").is("excluido_em", null).order("data").order("conta");
  const linhas = (s ?? []) as LinhaSaldo[];
  if (!linhas.length) return { conferencias: [], ultima: null, hoje: null };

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
  const crescente: Conferencia[] = [...porDia].map(([data, contas]) => ({ data, contas, total: contas.reduce((a, c) => a + n(c.valor), 0) }));
  crescente.forEach((c, i) => {
    if (i === 0) return;
    const ant = crescente[i - 1];
    const entrou = entre(entradas, ant.data, c.data);
    const saiu = entre(saidas, ant.data, c.data);
    const previsto = ant.total + entrou - saiu;
    c.anterior = { data: ant.data, entrou, saiu, previsto, diferenca: c.total - previsto };
  });

  const ultima = crescente[crescente.length - 1];
  const hojeISOv = hojeISO();
  const entrou = entre(entradas, ultima.data, hojeISOv);
  const saiu = entre(saidas, ultima.data, hojeISOv);
  return { conferencias: [...crescente].reverse(), ultima, hoje: { entrou, saiu, previsto: ultima.total + entrou - saiu } };
}
