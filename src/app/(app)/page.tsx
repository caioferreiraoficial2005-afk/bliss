import Link from "next/link";
import { redirect } from "next/navigation";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, brlCurto, DIAS_SEMANA, diasAte, diasAtrasISO, diaSemana, hojeISO, mesAtualISO, mesCurto, porcento, somarMeses } from "@/lib/formato";
import { filtroDespesas, mesesDaFolha, periodoDaUrl } from "@/lib/periodo";
import { BotaoExportar, SeletorPeriodo, Titulo } from "@/components/ui";
import { GraficoDiario, GraficoMensal, GraficoSemana } from "@/components/graficos";
import { resumoSaldo } from "@/lib/saldo";

export const metadata = { title: "Painel" };

type Resumo = { competencia: string; day_use: number; cozinha_bar: number; taxa_servico: number; outras_receitas: number; faturamento_liquido: number; despesas_total: number; lucro: number };
type Dia = { data: string; day_use: number; cozinha_bar: number; taxa_servico: number; observacao: string | null };

const n = (v: unknown) => Number(v ?? 0);
const soma = <T,>(lista: T[] | null, f: (x: T) => unknown) => (lista ?? []).reduce((a, x) => a + n(f(x)), 0);

export default async function Painel({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir();
  if (s.papel === "operador") redirect("/faturamento");
  const per = periodoDaUrl(await searchParams);
  const veFolha = s.papel === "admin" || s.papel === "contador";

  const supabase = await criarCliente();
  const inicioSemana = diasAtrasISO(120);
  const folhaMeses = mesesDaFolha(per);
  const [{ data: r }, { data: d }, { data: rec }, { data: desp }, { data: fol }, { data: abertas }] = await Promise.all([
    supabase.from("v_resumo_mensal").select("competencia, day_use, cozinha_bar, taxa_servico, outras_receitas, faturamento_liquido, despesas_total, lucro").order("competencia"),
    supabase.from("faturamento_diario").select("data, day_use, cozinha_bar, taxa_servico, observacao").is("excluido_em", null).gte("data", [inicioSemana, per.de].sort()[0]).order("data"),
    supabase.from("outras_receitas").select("valor").is("excluido_em", null).gte("data", per.de).lte("data", per.ate),
    supabase.from("despesas").select("tipo, valor, pago_em").is("excluido_em", null).or(filtroDespesas(per)),
    supabase.from("folha").select("salario, hora_extra, outros, pago_em").is("excluido_em", null).gte("competencia", folhaMeses.de).lte("competencia", folhaMeses.ate),
    supabase.from("despesas").select("valor, vencimento").is("excluido_em", null).is("pago_em", null).not("vencimento", "is", null),
  ]);
  const saldo = veFolha ? await resumoSaldo(supabase) : null;
  const resumos = (r ?? []) as Resumo[];
  const dias = (d ?? []) as Dia[];
  const doPeriodo = dias.filter((x) => x.data >= per.de && x.data <= per.ate);

  // ---------- números do período
  const dayUse = soma(doPeriodo, (x) => x.day_use);
  const bar = soma(doPeriodo, (x) => n(x.cozinha_bar) - n(x.taxa_servico));
  const outras = soma(rec, (x) => x.valor);
  const fat = dayUse + bar + outras;
  const folha = soma(fol, (x) => n(x.salario) + n(x.hora_extra) + n(x.outros));
  const compras = soma((desp ?? []).filter((x) => x.tipo === "variavel"), (x) => x.valor);
  const fixas = soma((desp ?? []).filter((x) => x.tipo === "fixa"), (x) => x.valor);
  const investimentos = soma((desp ?? []).filter((x) => x.tipo === "investimento"), (x) => x.valor);
  const despesas = folha + compras + fixas;
  const lucro = fat - despesas;
  // O que ainda não saiu do caixa (folha e contas marcadas "a pagar")
  const folhaAPagar = soma((fol ?? []).filter((x) => !x.pago_em), (x) => n(x.salario) + n(x.hora_extra) + n(x.outros));
  const despAPagar = soma((desp ?? []).filter((x) => !x.pago_em && x.tipo !== "investimento"), (x) => x.valor);
  const aPagar = (veFolha ? folhaAPagar : 0) + despAPagar;
  const pago = despesas - (veFolha ? folhaAPagar : 0) - despAPagar;
  const ateAgora = fat - pago;
  const diasAbertos = doPeriodo.filter((x) => n(x.day_use) + n(x.cozinha_bar) > 0).length;
  const mediaDia = diasAbertos ? (dayUse + bar) / diasAbertos : 0;
  const margem = fat > 0 ? 1 - compras / fat : 0;
  const equilibrio = margem > 0 && folha + fixas > 0 ? (folha + fixas) / margem : null;
  const anterior = per.modo === "mes" ? resumos.find((x) => x.competencia.slice(0, 7) === somarMeses(per.mes, -1)) : undefined;
  const delta = anterior ? lucro - n(anterior.lucro) : null;

  // ---------- dia da semana (últimos 4 meses)
  const porSemana = Array.from({ length: 7 }, () => ({ soma: 0, dias: 0 }));
  for (const x of dias.filter((x) => x.data >= inicioSemana)) {
    const t = n(x.day_use) + n(x.cozinha_bar) - n(x.taxa_servico);
    if (t <= 0) continue;
    porSemana[diaSemana(x.data)].soma += t;
    porSemana[diaSemana(x.data)].dias += 1;
  }
  const dadosSemana = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ dia: DIAS_SEMANA[i], media: porSemana[i].dias ? Math.round(porSemana[i].soma / porSemana[i].dias) : 0, dias: porSemana[i].dias }));
  const dadosDiario = doPeriodo.map((x) => ({ dia: x.data.slice(8), dayUse: n(x.day_use), cozinhaBar: n(x.cozinha_bar) - n(x.taxa_servico) }));
  const dadosMensal = resumos.map((x) => ({
    mes: mesCurto(x.competencia),
    dayUse: n(x.day_use),
    bar: n(x.cozinha_bar) - n(x.taxa_servico),
    outras: n(x.outras_receitas),
    despesas: n(x.despesas_total),
    lucro: n(x.lucro),
  }));

  // ---------- o que precisa de atenção (só o que pede ação)
  const atencao: React.ReactNode[] = [];
  const conferir = doPeriodo.filter((x) => x.observacao?.toLowerCase().includes("conferir"));
  if (conferir.length) atencao.push(<>Valores fora do normal em {conferir.map((x) => `${x.data.slice(8)}/${x.data.slice(5, 7)}`).join(" e ")}. <Link className="font-medium text-agua-600" href={`/faturamento?${per.query}`}>Conferir</Link></>);
  if (per.mes === mesAtualISO() && !dias.some((x) => x.data === hojeISO())) atencao.push(<>Hoje ainda não tem faturamento lançado. <Link className="font-medium text-agua-600" href="/faturamento">Lançar</Link></>);
  const vencidas = (abertas ?? []).filter((x) => diasAte(x.vencimento!) < 0);
  const semana = (abertas ?? []).filter((x) => diasAte(x.vencimento!) >= 0 && diasAte(x.vencimento!) <= 7);
  if (vencidas.length) atencao.unshift(<><b className="text-coral-600">{vencidas.length} {vencidas.length === 1 ? "conta vencida" : "contas vencidas"}</b> ({brl(soma(vencidas, (x) => x.valor))}). <Link className="font-medium text-agua-600" href="/a-pagar">Ver</Link></>);
  if (semana.length) atencao.push(<>{semana.length} {semana.length === 1 ? "conta vence" : "contas vencem"} nos próximos 7 dias ({brl(soma(semana, (x) => x.valor))}). <Link className="font-medium text-agua-600" href="/a-pagar">Ver</Link></>);
  if (fixas === 0 && fat > 0) atencao.push(<>Sem contas fixas neste período. <Link className="font-medium text-agua-600" href={`/despesas?${per.query}`}>Lançar</Link></>);
  if (veFolha && folha === 0 && fat > 0) atencao.push(<>Folha vazia neste período. <Link className="font-medium text-agua-600" href={`/folha?mes=${per.mes}`}>Gerar</Link></>);

  const positivo = lucro >= 0;

  return (
    <>
      <Titulo titulo="Painel" sub={`Olá, ${s.nome.split(" ")[0]}`}>
        <SeletorPeriodo per={per} caminho="/" />
        <BotaoExportar query={per.query} />
      </Titulo>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Faturamento */}
        <section className="cartao p-6 lg:col-span-6">
          <p className="text-sm font-medium text-agua-900/55">Faturamento</p>
          <p className="num mt-1 text-[34px] font-semibold leading-none tracking-tight">{brl(fat)}</p>
          <p className="mt-2 text-sm text-agua-900/50">
            {diasAbertos} {diasAbertos === 1 ? "dia aberto" : "dias abertos"} · média de {brlCurto(mediaDia)} por dia
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
            {[
              ["Day use", dayUse, "bg-agua-600"],
              ["Bar e restaurante", bar, "bg-[#a9cbff]"],
              ["Outras receitas", outras, "bg-areia-200"],
            ].map(([rotulo, valor, cor]) => (
              <div key={rotulo as string} className="rounded-2xl bg-white px-3 py-2.5 ring-1 ring-black/5">
                <p className="flex items-start gap-1.5 text-[11px] font-medium leading-tight text-agua-900/55">
                  <span className={`mt-[3px] inline-block h-2 w-2 shrink-0 rounded-full ${cor}`} />{rotulo as string}
                </p>
                <p className="num mt-0.5 font-semibold">{brlCurto(valor as number)}</p>
                <p className="text-[11px] text-agua-900/45">{fat ? Math.round(((valor as number) / fat) * 100) : 0}%</p>
              </div>
            ))}
          </div>
          <div className="mt-3">
            {dadosDiario.length ? <GraficoDiario dados={dadosDiario} /> : <p className="py-12 text-center text-sm text-agua-900/40">Sem lançamentos no período.</p>}
          </div>
        </section>

        {/* Despesas */}
        <section className="cartao p-6 lg:col-span-3">
          <p className="text-sm font-medium text-agua-900/55">Despesas</p>
          <p className="num mt-1 text-[28px] font-semibold leading-none tracking-tight">{brl(despesas)}</p>
          {aPagar > 0 && (
            <p className="mt-2 text-xs text-agua-900/55">
              Já pago <span className="num font-medium text-agua-900">{brlCurto(pago)}</span> · a pagar <Link href="/a-pagar" className="num font-medium text-sol-500 underline">{brlCurto(aPagar)}</Link>
            </p>
          )}
          <dl className="mt-6 space-y-3 text-sm">
            {[
              ...(veFolha ? [["Folha", folha] as const] : []),
              ["Compras", compras] as const,
              ["Contas fixas", fixas] as const,
            ].map(([rotulo, v]) => (
              <div key={rotulo}>
                <div className="flex justify-between">
                  <dt className="text-agua-900/55">{rotulo}</dt>
                  <dd className="num font-medium">{brlCurto(v)}</dd>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-black/5">
                  <div className="h-1.5 rounded-full bg-agua-900/70" style={{ width: `${despesas ? (v / despesas) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </dl>
        </section>

        {/* Lucro */}
        {veFolha ? (
          <section className={`rounded-3xl p-6 lg:col-span-3 ${positivo ? "bg-verde-500/10" : "bg-coral-500/10"}`}>
            <p className="text-sm font-medium text-agua-900/55">{aPagar > 0 ? "Lucro previsto" : "Lucro"}</p>
            <p className={`num mt-1 text-[28px] font-semibold leading-none tracking-tight ${positivo ? "text-verde-600" : "text-coral-600"}`}>{brl(lucro)}</p>
            {aPagar > 0 && (
              <p className="mt-2 text-xs text-agua-900/60">
                Contando só o que já foi pago: <b className={`num whitespace-nowrap ${ateAgora >= 0 ? "text-verde-600" : "text-coral-600"}`}>{brl(ateAgora)}</b>. Ainda faltam {brlCurto(aPagar)} para pagar.
              </p>
            )}
            {delta !== null && (
              <p className="mt-6 text-sm text-agua-900/60">
                <span className={`font-medium ${delta >= 0 ? "text-verde-600" : "text-coral-600"}`}>{delta >= 0 ? "+" : "−"}{brlCurto(Math.abs(delta))}</span>{" "}
                em relação a {mesCurto(anterior!.competencia)}
              </p>
            )}
            <p className="mt-2 text-sm text-agua-900/60">
              {fat > 0 ? <>De cada R$ 100 que entram, {positivo ? "sobram" : "faltam"} <b className="num">R$ {Math.abs(Math.round((lucro / fat) * 100))}</b>.</> : "Sem faturamento no período."}
            </p>
            {investimentos > 0 && (
              <p className="mt-3 border-t border-black/5 pt-3 text-xs text-agua-900/60">
                Investimentos no período: <b className="num">{brl(investimentos)}</b> (fora do lucro). Depois deles: <b className={`num whitespace-nowrap ${lucro - investimentos >= 0 ? "text-verde-600" : "text-coral-600"}`}>{brl(lucro - investimentos)}</b>.
              </p>
            )}
            {per.modo === "intervalo" && (
              <p className="mt-3 text-xs text-agua-900/50">Em datas soltas, a folha e as contas sem data contam o mês inteiro. Para o lucro certo, veja o mês fechado.</p>
            )}
          </section>
        ) : (
          <section className="cartao p-6 lg:col-span-3">
            <p className="text-sm font-medium text-agua-900/55">Lucro</p>
            <p className="mt-3 text-sm text-agua-900/55">Visível só para o administrador, porque inclui a folha.</p>
          </section>
        )}

        {/* Ponto de equilíbrio (cartão preto) */}
        {veFolha && (
          <section className="rounded-3xl bg-agua-900 p-6 text-white lg:col-span-4">
            <p className="text-sm font-medium text-white/55">Para empatar</p>
            {equilibrio ? (
              <>
                <p className="num mt-1 text-[28px] font-semibold leading-none tracking-tight">{brl(equilibrio)}</p>
                <p className="mt-2 text-sm text-white/55">É o faturamento que paga folha, contas e compras.</p>
                <div className="mt-6 h-2 rounded-full bg-white/15">
                  <div className={`h-2 rounded-full ${fat >= equilibrio ? "bg-verde-500" : "bg-coral-500"}`} style={{ width: `${Math.min(100, (fat / equilibrio) * 100)}%` }} />
                </div>
                <p className="mt-3 text-sm">
                  {fat >= equilibrio ? <>Passou <b className="num">{brl(fat - equilibrio)}</b> do empate.</> : <>Faltam <b className="num">{brl(equilibrio - fat)}</b>.</>}
                </p>
                <p className="mt-6 border-t border-white/10 pt-4 text-sm text-white/55">
                  Folha: <span className="num font-medium text-white">{porcento(fat > 0 ? folha / fat : NaN)}</span> do faturamento
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-white/55">Sem dados suficientes neste período.</p>
            )}
          </section>
        )}

        {/* Dinheiro: banco + caixa */}
        {veFolha && saldo && (
          <section className={`cartao p-6 ${atencao.length ? "lg:col-span-4" : "lg:col-span-8"}`}>
            <p className="text-sm font-medium text-agua-900/55">Dinheiro hoje (banco + caixa)</p>
            {saldo.ultima && saldo.hoje ? (
              <>
                <p className="num mt-1 text-[28px] font-semibold leading-none tracking-tight">{brl(saldo.hoje.previsto)}</p>
                <p className="mt-2 text-sm text-agua-900/55">
                  Previsto pelo sistema, a partir do saldo de {saldo.ultima.data.slice(8)}/{saldo.ultima.data.slice(5, 7)} ({brlCurto(saldo.ultima.total)}).
                </p>
                <ul className="mt-3 space-y-1 text-sm">
                  {saldo.porConta.map(({ conta, valor, data }) => (
                    <li key={conta.id} className="flex justify-between gap-2">
                      <span className="truncate text-agua-900/60">{conta.nome}</span>
                      {valor === null ? <span className="text-xs text-sol-500">não informado</span> : (
                        <span className="num font-medium">{brlCurto(valor)}{data !== saldo.ultima!.data && <span className="text-[11px] text-agua-900/40"> ({data!.slice(8)}/{data!.slice(5, 7)})</span>}</span>
                      )}
                    </li>
                  ))}
                </ul>
                {saldo.conferencias[0]?.anterior && !saldo.conferencias[0].anterior.incompleta && Math.abs(saldo.conferencias[0].anterior.diferenca) >= 1 && (
                  <p className="mt-2 text-sm">
                    Na última conferência faltou bater{" "}
                    <b className={`num ${saldo.conferencias[0].anterior.diferenca < 0 ? "text-coral-600" : ""}`}>{brl(Math.abs(saldo.conferencias[0].anterior.diferenca))}</b>.
                  </p>
                )}
                <Link href="/banco" className="mt-4 inline-block text-sm font-medium text-agua-600">Conferir saldo</Link>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm text-agua-900/60">Informe quanto tem no banco e no caixa para o sistema acompanhar e conferir.</p>
                <Link href="/banco" className="botao mt-4 inline-flex">Informar saldo</Link>
              </>
            )}
          </section>
        )}

        {/* Atenção */}
        {atencao.length > 0 && (
          <section className={`cartao p-6 ${veFolha ? "lg:col-span-4" : "lg:col-span-12"}`}>
            <h2 className="mb-3 text-base font-semibold">Para resolver</h2>
            <ul className="divide-y divide-black/5 text-sm">
              {atencao.map((a, i) => (
                <li key={i} className="flex gap-3 py-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sol-400" />
                  <span className="text-agua-900/80">{a}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {/* Mês a mês */}
        <section className="cartao p-6 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Mês a mês</h2>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-agua-900/55">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-agua-600" />Day use</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#a9cbff]" />Bar e restaurante</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#d7e6ff]" />Outras</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#d2d2d7]" />Despesas</span>
              {veFolha && <span className="flex items-center gap-1.5"><i className="h-0.5 w-3 rounded-full bg-agua-900" />Lucro</span>}
            </p>
          </div>
          <GraficoMensal dados={dadosMensal} comLucro={veFolha} />
        </section>

        {/* Dia da semana */}
        <section className="cartao p-6 lg:col-span-4">
          <h2 className="text-base font-semibold">Quanto rende cada dia da semana</h2>
          <p className="mb-4 text-sm text-agua-900/50">Média por dia aberto, últimos 4 meses</p>
          <GraficoSemana dados={dadosSemana} />
        </section>

      </div>
    </>
  );
}
