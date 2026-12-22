import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, dataBR, diasAte, hojeISO } from "@/lib/formato";
import { filtroDespesas, periodoDaUrl } from "@/lib/periodo";
import { BotaoExportar, SeletorPeriodo, Titulo, Vazio } from "@/components/ui";
import { BotaoAcao, BotaoRemover, Formulario } from "@/components/formularios";
import { FiltroLista } from "@/components/filtro";
import { CATEGORIAS_DESPESA_FIXAS, ehTipoDespesa, type TipoDespesa } from "@/lib/categorias";
import { copiarFixas, marcarPaga, removerDespesa, salvarDespesa } from "./actions";

export const metadata = { title: "Despesas" };

type Despesa = {
  id: number; competencia: string; data: string | null; tipo: TipoDespesa; categoria: string;
  fornecedor: string | null; descricao: string | null; setor: string | null; valor: number;
  numero_nota: string | null; chave_nfe: string | null; anexo_path: string | null;
  vencimento: string | null; pago_em: string | null; codigo_barras: string | null;
};

export default async function Despesas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir("admin", "gerente", "contador");
  const p = await searchParams;
  const per = periodoDaUrl(p);
  const mes = per.mes;
  const filtro = ehTipoDespesa(p.tipo) ? p.tipo : null;
  const podeEditar = s.papel !== "contador";

  const supabase = await criarCliente();
  const [{ data }, { data: cats }] = await Promise.all([
    supabase
      .from("despesas")
      .select("id, competencia, data, tipo, categoria, fornecedor, descricao, setor, valor, numero_nota, chave_nfe, anexo_path, vencimento, pago_em, codigo_barras")
      .is("excluido_em", null)
      .or(filtroDespesas(per))
      .order("tipo")
      .order("categoria")
      .order("data", { nullsFirst: true }),
    supabase.from("despesas").select("categoria").is("excluido_em", null).limit(1000),
  ]);
  const doPeriodo = (data ?? []) as Despesa[];
  const categorias = [...new Set([...(cats ?? []).map((c) => c.categoria), ...CATEGORIAS_DESPESA_FIXAS])].sort();
  const categoriasDoPeriodo = [...new Set(doPeriodo.map((d) => d.categoria))].sort();
  const cat = p.cat && categoriasDoPeriodo.includes(p.cat) ? p.cat : "";
  // "todas" = o período já filtrado pela categoria escolhida; o tipo (variável/fixa) filtra só a lista.
  const todas = cat ? doPeriodo.filter((d) => d.categoria === cat) : doPeriodo;
  const lista = filtro ? todas.filter((d) => d.tipo === filtro) : todas;
  const editar = p.editar ? doPeriodo.find((d) => d.id === Number(p.editar)) : undefined;
  const filtros: Record<string, string> = { ...(filtro ? { tipo: filtro } : {}), ...(cat ? { cat } : {}) };

  const totalVar = todas.filter((d) => d.tipo === "variavel").reduce((a, d) => a + Number(d.valor), 0);
  const totalFixa = todas.filter((d) => d.tipo === "fixa").reduce((a, d) => a + Number(d.valor), 0);
  const totalInv = todas.filter((d) => d.tipo === "investimento").reduce((a, d) => a + Number(d.valor), 0);
  const porCategoria = Object.entries(
    lista.reduce<Record<string, number>>((a, d) => ({ ...a, [d.categoria]: (a[d.categoria] ?? 0) + Number(d.valor) }), {}),
  ).sort((x, y) => y[1] - x[1]);
  const maior = porCategoria[0]?.[1] ?? 1;
  const semNota = todas.filter((d) => d.valor >= 500 && !d.numero_nota && !d.chave_nfe && !d.anexo_path).length;
  const aPagar = todas.filter((d) => !d.pago_em).reduce((a, d) => a + Number(d.valor), 0);
  const semFixas = !cat && totalFixa === 0 && per.modo === "mes";

  const url = (extra: Record<string, string>) => `/despesas?${per.query}&${new URLSearchParams({ ...filtros, ...extra })}`;

  return (
    <>
      <Titulo titulo="Despesas" sub="Compras do dia a dia e contas do mês">
        <SeletorPeriodo per={per} caminho="/despesas" extra={filtros} />
        <BotaoExportar query={`${per.query}&${new URLSearchParams({ abas: "despesas", ...filtros })}`} titulo="Baixa em Excel as despesas que estão na tela" />
      </Titulo>

      <div className="flex flex-wrap items-center gap-2 mb-5 text-sm">
        {[
          ["Todas", null],
          ["Variáveis", "variavel"],
          ["Fixas", "fixa"],
          ["Investimentos", "investimento"],
        ].map(([r, v]) => (
          <Link
            key={r}
            href={`/despesas?${per.query}${v ? `&tipo=${v}` : ""}${cat ? `&cat=${encodeURIComponent(cat)}` : ""}`}
            className={`rounded-full px-3 py-1 ${filtro === v ? "bg-agua-600 text-white" : "bg-areia-100 text-agua-800 hover:bg-areia-200"}`}
          >
            {r}
          </Link>
        ))}
        <FiltroLista
          param="cat"
          valor={cat}
          rotulo="Filtrar por categoria"
          todos="Todas as categorias"
          opcoes={categoriasDoPeriodo.map((c) => ({ valor: c, rotulo: c }))}
          base={`/despesas?${per.query}${filtro ? `&tipo=${filtro}` : ""}`}
        />
        {(cat || filtro) && <Link href={`/despesas?${per.query}`} className="text-xs text-agua-600 underline">Limpar filtros</Link>}
        {semNota > 0 && <span className="ml-auto text-xs text-sol-500">{semNota} despesa(s) acima de R$ 500 sem nota</span>}
      </div>

      <div className={`mb-6 grid gap-4 sm:grid-cols-2 ${totalInv > 0 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <Resumo rotulo="Variáveis" valor={totalVar} />
        <Resumo rotulo="Fixas" valor={totalFixa} />
        {totalInv > 0 && <Resumo rotulo="Investimentos" valor={totalInv} nota="fora do lucro da operação" />}
        <Resumo rotulo={cat ? "Total da categoria" : "Total (sem folha)"} valor={totalVar + totalFixa + totalInv} destaque nota={aPagar > 0 ? `${brl(aPagar)} ainda a pagar` : undefined} />
      </div>

      {podeEditar && semFixas && (
        <form action={copiarFixas} className="mb-6">
          <input type="hidden" name="mes" value={mes} />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sol-400/40 bg-sol-400/10 px-4 py-3 text-sm">
            <span>Este mês ainda não tem despesas fixas (energia, internet, sistemas…).</span>
            <button className="botao-sec">Copiar as fixas do mês anterior</button>
          </div>
        </form>
      )}

      {podeEditar && (
        <section id="form" className="cartao mb-6 scroll-mt-24 p-5">
          <h2 className="mb-3 font-semibold text-agua-900">{editar ? "Editar despesa" : "Lançar despesa"}</h2>
          <Formulario acao={salvarDespesa} limparAoSalvar={!editar} chave={editar ? JSON.stringify(editar) : "nova"} rotuloBotao={editar ? "Salvar alteração" : "Lançar despesa"}>
            {editar && <input type="hidden" name="id" value={editar.id} />}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="rotulo">Mês da despesa</label>
                <input type="month" name="competencia" required defaultValue={editar?.competencia.slice(0, 7) ?? mes} className="campo" />
              </div>
              <div>
                <label className="rotulo">Data da compra</label>
                <input type="date" name="data" defaultValue={editar?.data ?? hojeISO()} className="campo" />
              </div>
              <div>
                <label className="rotulo">Tipo</label>
                <select name="tipo" defaultValue={editar?.tipo ?? "variavel"} className="campo">
                  <option value="variavel">Variável (compra)</option>
                  <option value="fixa">Fixa (conta do mês)</option>
                  <option value="investimento">Investimento (infraestrutura, obra, equipamento)</option>
                </select>
              </div>
              <div>
                <label className="rotulo">Valor (R$)</label>
                <input name="valor" inputMode="decimal" required placeholder="0,00" defaultValue={editar?.valor ?? ""} className="campo num" />
              </div>
              <div>
                <label className="rotulo">Categoria</label>
                <input name="categoria" list="categorias" required maxLength={60} defaultValue={editar?.categoria ?? ""} placeholder="COZINHA, BAR…" className="campo" />
                <datalist id="categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
              </div>
              <div>
                <label className="rotulo">Fornecedor</label>
                <input name="fornecedor" maxLength={120} defaultValue={editar?.fornecedor ?? ""} className="campo" />
              </div>
              <div>
                <label className="rotulo">Descrição</label>
                <input name="descricao" maxLength={200} defaultValue={editar?.descricao ?? ""} className="campo" />
              </div>
              <div>
                <label className="rotulo">Situação</label>
                <select name="situacao" defaultValue={editar && !editar.pago_em ? "apagar" : "paga"} className="campo">
                  <option value="paga">Já paga</option>
                  <option value="apagar">A pagar (boleto, conta)</option>
                </select>
              </div>
              <div>
                <label className="rotulo">Vencimento</label>
                <input type="date" name="vencimento" defaultValue={editar?.vencimento ?? ""} className="campo" />
              </div>
              <div>
                <label className="rotulo">Setor</label>
                <input name="setor" maxLength={60} defaultValue={editar?.setor ?? ""} placeholder="Cozinha, piscina…" className="campo" />
              </div>
            </div>
            <details className="mt-4 rounded-2xl bg-white/70 p-4" open={Boolean(editar?.numero_nota || editar?.chave_nfe || editar?.anexo_path || editar?.codigo_barras)}>
              <summary className="cursor-pointer list-none text-sm font-medium text-agua-600">Nota fiscal ou boleto</summary>
              <div className="h-3" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="rotulo">Código de barras do boleto</label>
                  <input name="codigo_barras" inputMode="numeric" maxLength={70} defaultValue={editar?.codigo_barras ?? ""} className="campo num text-xs" />
                </div>
                <div>
                  <label className="rotulo">Número da nota</label>
                  <input name="numero_nota" maxLength={30} defaultValue={editar?.numero_nota ?? ""} className="campo" />
                </div>
                <div>
                  <label className="rotulo">Chave (44 números)</label>
                  <input name="chave_nfe" inputMode="numeric" maxLength={60} defaultValue={editar?.chave_nfe ?? ""} className="campo num text-xs" />
                </div>
                <div>
                  <label className="rotulo">Arquivo (nota ou boleto)</label>
                  <input type="file" name="anexo" accept=".pdf,.xml,image/jpeg,image/png,image/webp" className="campo file:mr-2 file:rounded-lg file:border-0 file:bg-agua-50 file:px-2 file:py-1 file:text-agua-700" />
                  {editar?.anexo_path && <p className="mt-1 text-xs text-agua-900/50">Já tem arquivo. Enviar outro substitui.</p>}
                </div>
              </div>
            </details>
          </Formulario>
          {editar && (<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/5 pt-4"><Link href={url({})} className="botao-sec">Cancelar edição</Link><BotaoRemover acao={removerDespesa} id={editar.id} rotulo="Excluir esta despesa" /></div>)}
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <section className="cartao overflow-x-auto">
          <ul className="divide-y divide-black/5 md:hidden">
            {lista.map((d) => (
              <li key={d.id} className="px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{d.fornecedor ?? d.descricao ?? d.categoria}</p>
                    <p className="truncate text-xs text-agua-900/55">
                      {d.categoria}{d.data ? ` · ${dataBR(d.data).slice(0, 5)}` : ""}{d.fornecedor && d.descricao ? ` · ${d.descricao}` : ""}
                    </p>
                    {!d.pago_em && <SeloAPagar vencimento={d.vencimento} />}
                  </div>
                  <p className="num shrink-0 font-semibold">{brl(d.valor)}</p>
                </div>
                {(podeEditar || d.anexo_path) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {podeEditar && !d.pago_em && <BotaoAcao acao={marcarPaga} campos={{ id: String(d.id) }} rotulo="Paguei" className="rounded-full bg-agua-600 px-3.5 py-2 text-xs font-medium text-white" />}
                    {d.anexo_path && <a className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/despesas/nota/${d.id}`} target="_blank" rel="noopener noreferrer">Ver nota</a>}
                    {podeEditar && <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`${url({ editar: String(d.id) })}#form`}>Editar</Link>}
                    {podeEditar && <BotaoRemover acao={removerDespesa} id={d.id} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <table className="tabela num hidden md:table">
            <thead>
              <tr><th>Data</th><th>Categoria</th><th>Fornecedor / descrição</th><th className="text-right">Valor</th><th>Nota</th><th /></tr>
            </thead>
            <tbody>
              {lista.map((d) => (
                <tr key={d.id}>
                  <td className="whitespace-nowrap">{dataBR(d.data)}</td>
                  <td className="whitespace-nowrap">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] ${d.tipo === "fixa" ? "bg-agua-100 text-agua-800" : d.tipo === "investimento" ? "bg-verde-500/10 text-verde-600" : "bg-areia-100 text-agua-900/70"}`}>{d.categoria}</span>
                  </td>
                  <td className="min-w-60">
                    <p className="font-medium">{d.fornecedor ?? "—"}</p>
                    {d.descricao && <p className="text-xs text-agua-900/55">{d.descricao}</p>}
                    {!d.pago_em && <SeloAPagar vencimento={d.vencimento} />}
                  </td>
                  <td className="text-right font-semibold">{brl(d.valor)}</td>
                  <td className="text-xs">
                    {d.anexo_path ? (
                      <a href={`/despesas/nota/${d.id}`} target="_blank" rel="noopener noreferrer" className="text-agua-600 underline">Abrir</a>
                    ) : d.numero_nota || d.chave_nfe ? (
                      <span title={d.chave_nfe ?? ""}>nº {d.numero_nota ?? "—"}</span>
                    ) : (
                      <span className="text-agua-900/30">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    {podeEditar && (
                      <div className="flex justify-end gap-1">
                        {!d.pago_em && <BotaoAcao acao={marcarPaga} campos={{ id: String(d.id) }} rotulo="Paguei" className="botao-perigo !text-agua-600 hover:!bg-agua-50" />}
                        <Link className="botao-perigo !text-agua-600 hover:!bg-agua-50" href={`${url({ editar: String(d.id) })}#form`}>Editar</Link>
                        <BotaoRemover acao={removerDespesa} id={d.id} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.length === 0 && <Vazio>{cat || filtro ? "Nenhuma despesa com esse filtro." : "Nenhuma despesa neste período."}</Vazio>}
        </section>

        <aside className="cartao h-fit p-4">
          <h2 className="mb-3 font-semibold text-agua-900">Onde o dinheiro foi</h2>
          <ul className="space-y-2">
            {porCategoria.map(([cat, v]) => (
              <li key={cat}>
                <div className="flex justify-between text-xs">
                  <span className="truncate pr-2">{cat}</span>
                  <span className="num font-semibold">{brl(v)}</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-black/5">
                  <div className="h-1.5 rounded-full bg-agua-600" style={{ width: `${Math.max(3, (v / maior) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {porCategoria.length === 0 && <p className="text-sm text-agua-900/45">Sem dados.</p>}
        </aside>
      </div>
    </>
  );
}

function Resumo({ rotulo, valor, destaque, nota }: { rotulo: string; valor: number; destaque?: boolean; nota?: string }) {
  return (
    <div className={`rounded-3xl p-5 ${destaque ? "bg-agua-900 text-white" : "bg-areia-100"}`}>
      <p className={`text-sm font-medium ${destaque ? "text-white/55" : "text-agua-900/55"}`}>{rotulo}</p>
      <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(valor)}</p>
      {nota && <p className={`mt-1 text-xs ${destaque ? "text-white/60" : "text-agua-900/55"}`}>{nota}</p>}
    </div>
  );
}

function SeloAPagar({ vencimento }: { vencimento: string | null }) {
  const n = vencimento ? diasAte(vencimento) : null;
  const cor = n !== null && n < 0 ? "bg-coral-500/10 text-coral-600" : "bg-sol-400/15 text-agua-900/80";
  return (
    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${cor}`}>
      A pagar{vencimento ? ` · vence ${dataBR(vencimento).slice(0, 5)}` : ""}
    </span>
  );
}
