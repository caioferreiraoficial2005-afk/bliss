import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, dataBR, DIAS_SEMANA, diaSemana, hojeISO } from "@/lib/formato";
import { periodoDaUrl } from "@/lib/periodo";
import { Aviso, BotaoExportar, SeletorPeriodo, Titulo, Vazio } from "@/components/ui";
import { BotaoRemover, Formulario } from "@/components/formularios";
import { FiltroLista } from "@/components/filtro";
import { DIAS_LONGOS, TIPOS_RECEITA } from "@/lib/categorias";
import { removerDia, removerReceita, salvarDia, salvarReceita } from "./actions";

export const metadata = { title: "Faturamento" };


type Dia = { id: number; data: string; day_use: number; cozinha_bar: number; taxa_servico: number; observacao: string | null };
type Receita = { id: number; data: string; tipo: keyof typeof TIPOS_RECEITA; descricao: string | null; valor: number };

const pct = (parte: number, todo: number) => `${todo ? Math.round((parte / todo) * 100) : 0}%`;

export default async function Faturamento({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir("admin", "gerente", "contador", "operador");
  const p = await searchParams;
  const per = periodoDaUrl(p);
  const podeLancar = s.papel !== "contador";
  const podeRemover = s.papel === "admin" || s.papel === "gerente";
  const caixa = s.papel === "operador";

  const supabase = await criarCliente();
  let consultaDias = supabase.from("faturamento_diario").select("id, data, day_use, cozinha_bar, taxa_servico, observacao").is("excluido_em", null).order("data");
  let consultaRec = supabase.from("outras_receitas").select("id, data, tipo, descricao, valor").is("excluido_em", null).order("data");
  if (!caixa) {
    consultaDias = consultaDias.gte("data", per.de).lte("data", per.ate);
    consultaRec = consultaRec.gte("data", per.de).lte("data", per.ate);
  }
  const [{ data: dias = [] }, { data: receitas = [] }] = await Promise.all([consultaDias, consultaRec]);
  const todosDias = (dias ?? []) as Dia[];
  const todasRec = (receitas ?? []) as Receita[];

  // Filtros da tela: dia da semana (lista de dias) e tipo (outras receitas).
  const dia = !caixa && p.dia && /^[0-6]$/.test(p.dia) ? p.dia : "";
  const rec = !caixa && p.rec && p.rec in TIPOS_RECEITA ? p.rec : "";
  const listaDias = dia ? todosDias.filter((d) => diaSemana(d.data) === Number(dia)) : todosDias;
  const listaRec = rec ? todasRec.filter((r) => r.tipo === rec) : todasRec;
  const filtros: Record<string, string> = { ...(dia ? { dia } : {}), ...(rec ? { rec } : {}) };
  const q = `${per.query}${Object.keys(filtros).length ? `&${new URLSearchParams(filtros)}` : ""}`;

  const editarDia = p.editar ? todosDias.find((d) => d.id === Number(p.editar)) : undefined;
  const editarRec = p.editarReceita ? todasRec.find((r) => r.id === Number(p.editarReceita)) : undefined;

  const tot = listaDias.reduce(
    (a, d) => ({ du: a.du + Number(d.day_use), cb: a.cb + Number(d.cozinha_bar), tx: a.tx + Number(d.taxa_servico) }),
    { du: 0, cb: 0, tx: 0 },
  );
  const totRec = listaRec.reduce((a, r) => a + Number(r.valor), 0);
  const hoje = hojeISO();
  const jaLancouHoje = todosDias.some((d) => d.data === hoje);

  return (
    <>
      <Titulo titulo="Faturamento" sub={caixa ? "Últimos 7 dias" : "Day use, bar e restaurante e outras receitas"}>
        {!caixa && <><SeletorPeriodo per={per} caminho="/faturamento" extra={filtros} /><BotaoExportar query={`${q}&abas=faturamento`} titulo="Baixa em Excel o faturamento que está na tela" /></>}
      </Titulo>

      {podeLancar && (
        <section className="cartao mb-6 p-5">
          <h2 className="mb-1 font-semibold text-agua-900">{editarDia ? `Editar ${dataBR(editarDia.data)}` : "Lançar um dia"}</h2>
          {!editarDia && !jaLancouHoje && <p className="mb-3 text-xs text-sol-500">Hoje ainda não tem lançamento.</p>}
          <Formulario acao={salvarDia} chave={editarDia ? JSON.stringify(editarDia) : "novo"} rotuloBotao={editarDia ? "Salvar alteração" : "Lançar dia"} limparAoSalvar={!editarDia}>
            {editarDia && <input type="hidden" name="id" value={editarDia.id} />}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="rotulo">Data</label>
                <input type="date" name="data" required defaultValue={editarDia?.data ?? hoje} max={hoje} className="campo" />
              </div>
              <div>
                <label className="rotulo">Day use (R$)</label>
                <input name="day_use" inputMode="decimal" required placeholder="0,00" defaultValue={editarDia?.day_use ?? ""} className="campo num" />
              </div>
              <div>
                <label className="rotulo">Bar e restaurante (R$)</label>
                <input name="cozinha_bar" inputMode="decimal" required placeholder="0,00" defaultValue={editarDia?.cozinha_bar ?? ""} className="campo num" />
              </div>
              <div>
                <label className="rotulo">Taxa de serviço (R$)</label>
                <input name="taxa_servico" inputMode="decimal" placeholder="0,00" defaultValue={editarDia?.taxa_servico ?? ""} className="campo num" />
              </div>
              <div>
                <label className="rotulo">Observação</label>
                <input name="observacao" maxLength={500} defaultValue={editarDia?.observacao ?? ""} className="campo" />
              </div>
            </div>
            <p className="mt-2 text-xs text-agua-900/50">Bar e restaurante com a taxa incluída. A taxa sai do faturamento líquido (vai pra equipe).</p>
          </Formulario>
          {editarDia && (podeRemover ? (<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/5 pt-4"><Link href={`/faturamento?${q}`} className="botao-sec">Cancelar edição</Link><BotaoRemover acao={removerDia} id={editarDia.id} rotulo="Excluir este dia" /></div>) : <Link href={`/faturamento?${q}`} className="mt-2 inline-block text-xs text-agua-600 underline">Cancelar edição</Link>)}
        </section>
      )}

      {listaDias.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-3xl bg-areia-100 p-4 sm:p-5">
            <p className="flex items-center gap-1.5 text-sm font-medium text-agua-900/55"><span className="h-2 w-2 rounded-full bg-agua-600" />Day use</p>
            <p className="num mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{brl(tot.du)}</p>
            <p className="mt-1 text-xs text-agua-900/50">{pct(tot.du, tot.du + tot.cb - tot.tx)} · média {brl(tot.du / listaDias.length)}/dia</p>
          </div>
          <div className="rounded-3xl bg-areia-100 p-4 sm:p-5">
            <p className="flex items-center gap-1.5 text-sm font-medium text-agua-900/55"><span className="h-2 w-2 rounded-full bg-[#a9cbff]" />Bar e restaurante</p>
            <p className="num mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{brl(tot.cb - tot.tx)}</p>
            <p className="mt-1 text-xs text-agua-900/50">{pct(tot.cb - tot.tx, tot.du + tot.cb - tot.tx)} · sem a taxa de serviço</p>
          </div>
          <div className="rounded-3xl bg-areia-100 p-4 sm:p-5">
            <p className="text-sm font-medium text-agua-900/55">Taxa de serviço</p>
            <p className="num mt-1 text-xl font-semibold tracking-tight text-agua-900/70 sm:text-2xl">{brl(tot.tx)}</p>
            <p className="mt-1 text-xs text-agua-900/50">vai para a equipe</p>
          </div>
          <div className="rounded-3xl bg-agua-900 p-4 text-white sm:p-5">
            <p className="text-sm font-medium text-white/55">Total dos dias</p>
            <p className="num mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{brl(tot.du + tot.cb - tot.tx)}</p>
            <p className="mt-1 text-xs text-white/60">{listaDias.length} {listaDias.length === 1 ? "dia" : "dias"}{totRec > 0 ? ` · + ${brl(totRec)} de outras receitas` : ""}</p>
          </div>
        </div>
      )}

      <section className="cartao mb-6 overflow-x-auto">
        {!caixa && (
          <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
            <FiltroLista
              param="dia"
              valor={dia}
              rotulo="Filtrar por dia da semana"
              todos="Todos os dias"
              opcoes={DIAS_LONGOS.map((r, i) => ({ valor: String(i), rotulo: `Só ${r.toLowerCase()}` }))}
              base={`/faturamento?${per.query}${rec ? `&rec=${rec}` : ""}`}
            />
            {dia && <span className="text-xs text-agua-900/50">{listaDias.length} dia(s)</span>}
          </div>
        )}
        <ul className="mt-2 divide-y divide-black/5 md:hidden">
          {listaDias.map((d) => {
            const liquido = Number(d.day_use) + Number(d.cozinha_bar) - Number(d.taxa_servico);
            return (
              <li key={d.id} className="px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium">{dataBR(d.data).slice(0, 5)} <span className="font-normal text-agua-900/45">{DIAS_SEMANA[diaSemana(d.data)]}</span></p>
                  <p className="num text-base font-semibold">{brl(liquido)}</p>
                </div>
                <p className="num mt-1 text-xs text-agua-900/55">
                  Day use {brl(d.day_use)} · Bar e rest. {brl(d.cozinha_bar)}{Number(d.taxa_servico) > 0 ? ` · Taxa ${brl(d.taxa_servico)}` : ""}
                </p>
                {d.observacao && <p className="mt-1 text-xs text-sol-500">{d.observacao}</p>}
                {(podeLancar || podeRemover) && (
                  <div className="mt-3 flex items-center gap-2">
                    {podeLancar && <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/faturamento?${q}&editar=${d.id}`}>Editar</Link>}
                    {podeRemover && <BotaoRemover acao={removerDia} id={d.id} />}
                  </div>
                )}
              </li>
            );
          })}
          {listaDias.length > 0 && (
            <li className="px-5 py-4">
              <div className="flex items-baseline justify-between font-semibold">
                <span>{listaDias.length} dias</span>
                <span className="num">{brl(tot.du + tot.cb - tot.tx)}</span>
              </div>
              <dl className="num mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-agua-900/60">Day use</dt><dd className="font-medium">{brl(tot.du)}</dd></div>
                <div className="flex justify-between"><dt className="text-agua-900/60">Bar e restaurante</dt><dd className="font-medium">{brl(tot.cb)}</dd></div>
                {tot.tx > 0 && <div className="flex justify-between"><dt className="text-agua-900/60">Taxa de serviço (sai)</dt><dd className="font-medium text-agua-900/60">−{brl(tot.tx)}</dd></div>}
              </dl>
            </li>
          )}
        </ul>
        <table className="tabela num hidden md:table">
          <thead>
            <tr>
              <th>Data</th><th>Dia</th><th className="text-right">Day use</th><th className="text-right">Bar e restaurante</th>
              <th className="text-right">Taxa</th><th className="text-right">Líquido</th><th>Obs.</th><th />
            </tr>
          </thead>
          <tbody>
            {listaDias.map((d) => {
              const liquido = Number(d.day_use) + Number(d.cozinha_bar) - Number(d.taxa_servico);
              return (
                <tr key={d.id}>
                  <td>{dataBR(d.data)}</td>
                  <td className="text-agua-900/60">{DIAS_SEMANA[diaSemana(d.data)]}</td>
                  <td className="text-right">{brl(d.day_use)}</td>
                  <td className="text-right">{brl(d.cozinha_bar)}</td>
                  <td className="text-right text-agua-900/60">{brl(d.taxa_servico)}</td>
                  <td className="text-right font-semibold">{brl(liquido)}</td>
                  <td className="max-w-48 truncate text-xs text-sol-500" title={d.observacao ?? ""}>{d.observacao}</td>
                  <td className="whitespace-nowrap text-right">
                    <div className="flex justify-end gap-1">
                      {podeLancar && <Link className="botao-perigo !text-agua-600 hover:!bg-agua-50" href={`/faturamento?${q}&editar=${d.id}`}>Editar</Link>}
                      {podeRemover && <BotaoRemover acao={removerDia} id={d.id} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {listaDias.length > 0 && (
            <tfoot>
              <tr className="font-semibold text-agua-900">
                <td className="px-3 py-3" colSpan={2}>{listaDias.length} dias</td>
                <td className="px-3 text-right">{brl(tot.du)}</td>
                <td className="px-3 text-right">{brl(tot.cb)}</td>
                <td className="px-3 text-right">{brl(tot.tx)}</td>
                <td className="px-3 text-right">{brl(tot.du + tot.cb - tot.tx)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
        {listaDias.length === 0 && <Vazio>Nenhum dia lançado neste período.</Vazio>}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {podeLancar && (
          <div className="cartao p-5">
            <h2 className="mb-3 font-semibold text-agua-900">{editarRec ? "Editar receita" : "Outra receita"}</h2>
            <Formulario acao={salvarReceita} chave={editarRec ? JSON.stringify(editarRec) : "nova"} limparAoSalvar={!editarRec}>
              {editarRec && <input type="hidden" name="id" value={editarRec.id} />}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="rotulo">Data</label>
                  <input type="date" name="data" required defaultValue={editarRec?.data ?? hoje} className="campo" />
                </div>
                <div>
                  <label className="rotulo">Tipo</label>
                  <select name="tipo" required defaultValue={editarRec?.tipo ?? "passaporte"} className="campo">
                    {Object.entries(TIPOS_RECEITA).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="rotulo">Valor (R$)</label>
                  <input name="valor" inputMode="decimal" required defaultValue={editarRec?.valor ?? ""} className="campo num" />
                </div>
                <div>
                  <label className="rotulo">Descrição</label>
                  <input name="descricao" maxLength={200} defaultValue={editarRec?.descricao ?? ""} className="campo" />
                </div>
              </div>
            </Formulario>
            {editarRec && podeRemover && (<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/5 pt-4"><Link href={`/faturamento?${q}`} className="botao-sec">Cancelar edição</Link><BotaoRemover acao={removerReceita} id={editarRec.id} rotulo="Excluir esta receita" /></div>)}
          </div>
        )}
        <div className="cartao overflow-x-auto">
          <div className="flex items-center justify-between px-4 pt-4">
            <h2 className="font-semibold text-agua-900">Outras receitas</h2>
            <span className="num text-sm font-semibold text-agua-700">{brl(totRec)}</span>
          </div>
          {!caixa && (
            <div className="px-4 pt-3">
              <FiltroLista
                param="rec"
                valor={rec}
                rotulo="Filtrar por tipo de receita"
                todos="Todos os tipos"
                opcoes={Object.entries(TIPOS_RECEITA).map(([v, r]) => ({ valor: v, rotulo: r }))}
                base={`/faturamento?${per.query}${dia ? `&dia=${dia}` : ""}`}
              />
            </div>
          )}
          <ul className="mt-2 divide-y divide-black/5 md:hidden">
            {listaRec.map((r) => (
              <li key={r.id} className="px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium">{TIPOS_RECEITA[r.tipo]} <span className="font-normal text-agua-900/45">{dataBR(r.data).slice(0, 5)}</span></p>
                  <p className="num font-semibold">{brl(r.valor)}</p>
                </div>
                {r.descricao && <p className="mt-1 text-xs text-agua-900/55">{r.descricao}</p>}
                {(podeLancar || podeRemover) && (
                  <div className="mt-3 flex items-center gap-2">
                    {podeLancar && <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/faturamento?${q}&editarReceita=${r.id}`}>Editar</Link>}
                    {podeRemover && <BotaoRemover acao={removerReceita} id={r.id} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <table className="tabela num mt-2 hidden md:table">
            <tbody>
              {listaRec.map((r) => (
                <tr key={r.id}>
                  <td>{dataBR(r.data)}</td>
                  <td>{TIPOS_RECEITA[r.tipo]}</td>
                  <td className="text-xs text-agua-900/60">{r.descricao}</td>
                  <td className="text-right font-semibold">{brl(r.valor)}</td>
                  <td className="text-right">
                    <div className="flex justify-end gap-1">
                      {podeLancar && <Link className="botao-perigo !text-agua-600 hover:!bg-agua-50" href={`/faturamento?${q}&editarReceita=${r.id}`}>Editar</Link>}
                      {podeRemover && <BotaoRemover acao={removerReceita} id={r.id} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {listaRec.length === 0 && <Vazio>Nenhuma receita extra.</Vazio>}
        </div>
      </section>

      {caixa && <div className="mt-6"><Aviso>Como caixa, você só corrige o que lançou nas últimas 12 horas. Para mudar algo mais antigo, peça ao gerente.</Aviso></div>}
    </>
  );
}
