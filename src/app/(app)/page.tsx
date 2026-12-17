import Link from "next/link";
import { redirect } from "next/navigation";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, brlCurto, DIAS_SEMANA, diasAtrasISO, diaSemana, fimDoMes, hojeISO, mesAtualISO, mesCurto, mesDaUrl, porcento, somarMeses } from "@/lib/formato";
import { Aviso, SeletorMes, Titulo } from "@/components/ui";
import { GraficoDiario, GraficoMensal, GraficoSemana } from "@/components/graficos";

export const metadata = { title: "Painel" };

type Resumo = {
  competencia: string; dias_abertos: number; day_use: number; cozinha_bar: number; taxa_servico: number;
  outras_receitas: number; faturamento_liquido: number; folha: number; despesas_variaveis: number;
  despesas_fixas: number; despesas_total: number; lucro: number;
};
type Dia = { data: string; day_use: number; cozinha_bar: number; taxa_servico: number; observacao: string | null };

const n = (v: unknown) => Number(v ?? 0);

export default async function Painel({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir();
  if (s.papel === "operador") redirect("/faturamento");
  const p = await searchParams;
  const mes = mesDaUrl(p.mes);
  const anterior = somarMeses(mes, -1);
  const veFolha = s.papel === "admin" || s.papel === "contador";

  const supabase = await criarCliente();
  const inicio90 = diasAtrasISO(120);
  const [{ data: r }, { data: d }] = await Promise.all([
    supabase.from("v_resumo_mensal").select("*").order("competencia"),
    supabase.from("faturamento_diario").select("data, day_use, cozinha_bar, taxa_servico, observacao").is("excluido_em", null).gte("data", [inicio90, `${anterior}-01`].sort()[0]).order("data"),
  ]);
  const resumos = ((r ?? []) as Resumo[]).map((x) => ({ ...x, mes: x.competencia.slice(0, 7) }));
  const dias = (d ?? []) as Dia[];

  const vazio = { dias_abertos: 0, day_use: 0, cozinha_bar: 0, taxa_servico: 0, outras_receitas: 0, faturamento_liquido: 0, folha: 0, despesas_variaveis: 0, despesas_fixas: 0, despesas_total: 0, lucro: 0 };
  const atual = resumos.find((x) => x.mes === mes) ?? { ...vazio, mes, competencia: `${mes}-01` };
  const ant = resumos.find((x) => x.mes === anterior);

  // ---------- indicadores
  const fat = n(atual.faturamento_liquido);
  const folha = n(atual.folha);
  const variaveis = n(atual.despesas_variaveis);
  const fixas = n(atual.despesas_fixas);
  const lucro = n(atual.lucro);
  const custosFixos = folha + fixas;
  const margem = fat > 0 ? 1 - variaveis / fat : 0;
  const pontoEquilibrio = margem > 0 ? custosFixos / margem : null;
  const pesoFolha = fat > 0 ? folha / fat : NaN;
  const barPorDayUse = n(atual.day_use) > 0 ? n(atual.cozinha_bar) / n(atual.day_use) : NaN;
  const mediaDia = n(atual.dias_abertos) > 0 ? (n(atual.day_use) + n(atual.cozinha_bar) - n(atual.taxa_servico)) / n(atual.dias_abertos) : 0;
  const deltaLucro = ant ? lucro - n(ant.lucro) : null;

  // ---------- dia da semana (últimos ~4 meses)
  const porSemana = Array.from({ length: 7 }, () => ({ soma: 0, dias: 0 }));
  for (const x of dias.filter((x) => x.data >= inicio90)) {
    const t = n(x.day_use) + n(x.cozinha_bar) - n(x.taxa_servico);
    if (t <= 0) continue;
    porSemana[diaSemana(x.data)].soma += t;
    porSemana[diaSemana(x.data)].dias += 1;
  }
  const dadosSemana = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ dia: DIAS_SEMANA[i], media: porSemana[i].dias ? Math.round(porSemana[i].soma / porSemana[i].dias) : 0, dias: porSemana[i].dias }));
  const fimSemana = dadosSemana.filter((x) => ["Sáb", "Dom"].includes(x.dia)).reduce((a, x) => a + x.media, 0) / 2;
  const meioSemana = dadosSemana.filter((x) => ["Qua", "Qui"].includes(x.dia)).reduce((a, x) => a + x.media, 0) / 2;

  // ---------- diário do mês
  const doMes = dias.filter((x) => x.data >= `${mes}-01` && x.data <= fimDoMes(mes));
  const dadosDiario = doMes.map((x) => ({ dia: x.data.slice(8), dayUse: n(x.day_use), cozinhaBar: n(x.cozinha_bar) - n(x.taxa_servico) }));

  // ---------- alertas
  const alertas: { tipo: "perigo" | "alerta" | "info"; texto: React.ReactNode }[] = [];
  if (veFolha && lucro < 0 && fat > 0) alertas.push({ tipo: "perigo", texto: <>O mês está <b>no vermelho</b>: {brl(lucro)}. Despesas ({brl(atual.despesas_total)}) maiores que o faturamento.</> });
  const conferir = doMes.filter((x) => x.observacao?.toLowerCase().includes("conferir"));
  if (conferir.length) alertas.push({ tipo: "alerta", texto: <>{conferir.length} dia(s) com valor fora do normal marcado(s) para conferir: {conferir.map((x) => x.data.slice(8) + "/" + x.data.slice(5, 7)).join(", ")}. <Link className="underline" href={`/faturamento?mes=${mes}`}>Ver</Link></> });
  if (mes === mesAtualISO() && !dias.some((x) => x.data === hojeISO())) alertas.push({ tipo: "info", texto: <>Hoje ainda não tem faturamento lançado. <Link className="underline" href="/faturamento">Lançar</Link></> });
  if (fixas === 0 && fat > 0) alertas.push({ tipo: "alerta", texto: <>Nenhuma despesa fixa lançada neste mês (energia, internet…). O lucro está maior do que o real. <Link className="underline" href={`/despesas?mes=${mes}`}>Lançar</Link></> });
  if (veFolha && folha === 0 && fat > 0) alertas.push({ tipo: "alerta", texto: <>A folha deste mês está vazia — o lucro está maior do que o real. <Link className="underline" href={`/folha?mes=${mes}`}>Gerar folha</Link></> });

  const dadosMensal = resumos.map((x) => ({ mes: mesCurto(x.competencia), faturamento: n(x.faturamento_liquido), despesas: n(x.despesas_total), lucro: n(x.lucro) }));

  return (
    <>
      <Titulo titulo={`Olá, ${s.nome.split(" ")[0]}`} sub="Como o Bliss está indo">
        <SeletorMes mes={mes} caminho="/" />
      </Titulo>

      {alertas.length > 0 && (
        <div className="mb-6 space-y-2">
          {alertas.map((a, i) => <Aviso key={i} tipo={a.tipo}>{a.texto}</Aviso>)}
        </div>
      )}

      {/* ---------- linha principal */}
      <div className="mb-6 grid gap-4 lg:grid-cols-4">
        {veFolha ? (
          <div className={`cartao p-5 lg:col-span-2 ${lucro >= 0 ? "bg-gradient-to-br from-agua-600 to-agua-800" : "bg-gradient-to-br from-coral-500 to-coral-600"} text-white`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-white/75">Lucro do mês</p>
            <p className="num mt-1 text-4xl font-bold">{brl(lucro)}</p>
            {deltaLucro !== null && (
              <p className="mt-2 text-sm text-white/85">
                {deltaLucro >= 0 ? "▲" : "▼"} {brl(Math.abs(deltaLucro))} {deltaLucro >= 0 ? "a mais" : "a menos"} que {mesCurto(`${anterior}-01`)} ({brl(ant?.lucro)})
              </p>
            )}
            <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
              <div><p className="text-white/70">Faturamento</p><p className="num text-base font-semibold">{brlCurto(fat)}</p></div>
              <div><p className="text-white/70">Despesas</p><p className="num text-base font-semibold">{brlCurto(atual.despesas_total)}</p></div>
              <div><p className="text-white/70">Dias abertos</p><p className="num text-base font-semibold">{atual.dias_abertos}</p></div>
            </div>
          </div>
        ) : (
          <div className="cartao bg-gradient-to-br from-agua-600 to-agua-800 p-5 text-white lg:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/75">Faturamento do mês</p>
            <p className="num mt-1 text-4xl font-bold">{brl(fat)}</p>
            <p className="mt-2 text-sm text-white/80">{atual.dias_abertos} dias abertos · o lucro só aparece para o administrador (inclui a folha).</p>
          </div>
        )}

        <Indicador titulo="Média por dia aberto" valor={brl(mediaDia)} dica="Faturamento líquido de bilheteria + bar, dividido pelos dias que abriu." />
        <Indicador
          titulo="Bar por R$ 1 de ingresso"
          valor={Number.isFinite(barPorDayUse) ? `R$ ${barPorDayUse.toFixed(2).replace(".", ",")}` : "—"}
          dica="Quanto o cliente gasta na cozinha/bar para cada real de day use. Quanto maior, melhor."
        />
      </div>

      {/* ---------- saúde financeira */}
      {veFolha && (
        <div className="mb-6 grid gap-4 lg:grid-cols-3">
          <div className="cartao p-5">
            <p className="rotulo">Para onde vai cada R$ 100 faturados</p>
            <BarraComposicao fat={fat} partes={[
              { r: "Folha", v: folha, cor: "bg-agua-700" },
              { r: "Compras", v: variaveis, cor: "bg-sol-400" },
              { r: "Contas fixas", v: fixas, cor: "bg-agua-400" },
            ]} lucro={lucro} />
          </div>
          <div className="cartao p-5">
            <p className="rotulo">Ponto de equilíbrio</p>
            {pontoEquilibrio ? (
              <>
                <p className="num text-2xl font-bold text-agua-900">{brl(pontoEquilibrio)}</p>
                <p className="text-xs text-agua-900/60">É quanto precisa faturar no mês só para empatar (pagar folha, contas e compras).</p>
                <div className="mt-3 h-3 rounded-full bg-areia-100">
                  <div className={`h-3 rounded-full ${fat >= pontoEquilibrio ? "bg-verde-500" : "bg-coral-500"}`} style={{ width: `${Math.min(100, (fat / pontoEquilibrio) * 100)}%` }} />
                </div>
                <p className="mt-1 text-xs text-agua-900/60">
                  {fat >= pontoEquilibrio ? `Passou ${brl(fat - pontoEquilibrio)} do empate ✓` : `Faltam ${brl(pontoEquilibrio - fat)} para empatar`}
                </p>
              </>
            ) : <p className="text-sm text-agua-900/50">Sem dados suficientes.</p>}
          </div>
          <div className="cartao p-5">
            <p className="rotulo">Peso da folha</p>
            <p className={`num text-2xl font-bold ${pesoFolha > 0.4 ? "text-coral-600" : "text-agua-900"}`}>{porcento(pesoFolha)}</p>
            <p className="text-xs text-agua-900/60">do faturamento vai para salários ({brl(folha)}).</p>
            <p className="mt-3 text-xs text-agua-900/50">Referência comum em lazer e alimentação: até 30–35%.</p>
          </div>
        </div>
      )}

      {/* ---------- gráficos */}
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="font-semibold text-agua-900">Mês a mês</h2>
          <p className="mb-3 text-xs text-agua-900/55">Faturamento líquido, despesas{veFolha ? " (com folha)" : ""} e lucro</p>
          <GraficoMensal dados={dadosMensal} />
        </section>
        <section className="cartao p-5">
          <h2 className="font-semibold text-agua-900">Qual dia vale a pena abrir?</h2>
          <p className="mb-3 text-xs text-agua-900/55">
            Média por dia aberto nos últimos 4 meses.{" "}
            {meioSemana > 0 && fimSemana > 0 && <>Um sábado/domingo rende em média <b>{Math.round(fimSemana / meioSemana)}×</b> uma quarta/quinta.</>}
          </p>
          <GraficoSemana dados={dadosSemana} />
        </section>
        <section className="cartao p-5 xl:col-span-2">
          <h2 className="font-semibold text-agua-900">Dia a dia de {mesCurto(`${mes}-01`)}</h2>
          <p className="mb-3 text-xs text-agua-900/55">Day use + cozinha/bar (sem a taxa de serviço)</p>
          {dadosDiario.length ? <GraficoDiario dados={dadosDiario} /> : <p className="py-10 text-center text-sm text-agua-900/45">Sem lançamentos neste mês.</p>}
        </section>
      </div>
    </>
  );
}

function Indicador({ titulo, valor, dica }: { titulo: string; valor: string; dica: string }) {
  return (
    <div className="cartao p-5">
      <p className="rotulo">{titulo}</p>
      <p className="num text-2xl font-bold text-agua-900">{valor}</p>
      <p className="mt-1 text-xs text-agua-900/55">{dica}</p>
    </div>
  );
}

function BarraComposicao({ fat, partes, lucro }: { fat: number; partes: { r: string; v: number; cor: string }[]; lucro: number }) {
  if (fat <= 0) return <p className="text-sm text-agua-900/50">Sem faturamento no mês.</p>;
  const total = Math.max(fat, partes.reduce((a, p) => a + p.v, 0));
  const itens = [...partes, ...(lucro > 0 ? [{ r: "Lucro", v: lucro, cor: "bg-verde-500" }] : [])];
  return (
    <>
      <div className="mt-2 flex h-4 overflow-hidden rounded-full bg-areia-100">
        {itens.map((p) => <div key={p.r} className={p.cor} style={{ width: `${(p.v / total) * 100}%` }} title={p.r} />)}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-1 text-xs">
        {itens.map((p) => (
          <li key={p.r} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${p.cor}`} />
            {p.r}: <b className="num">R$ {Math.round((p.v / fat) * 100)}</b>
          </li>
        ))}
      </ul>
      {lucro < 0 && <p className="mt-2 text-xs text-coral-600">Gasta R$ {Math.round(((fat - lucro) / fat) * 100)} para cada R$ 100 que entra.</p>}
    </>
  );
}
