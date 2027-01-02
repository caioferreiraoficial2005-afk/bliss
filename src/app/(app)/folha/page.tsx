import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, dataBR, mesDaUrl, mesLongo } from "@/lib/formato";
import { mesAnterior, trabalhaNoMes } from "@/lib/equipe";
import { Aviso, BotaoExportar, SeletorMes, Titulo, Vazio } from "@/components/ui";
import { BotaoAcao, BotaoRemover, Formulario } from "@/components/formularios";
import { gerarFolha, pagarFolhaDoMes, removerLancamento, salvarFuncionario, salvarLancamento } from "./actions";

export const metadata = { title: "Funcionários e folha" };

type Func = { id: number; nome: string; setor: string | null; funcao: string | null; salario_base: number | null; ativo: boolean; data_admissao: string | null; data_saida: string | null };
type Lanc = {
  id: number; funcionario_id: number; descricao: string | null; salario: number; hora_extra: number; outros: number;
  diarias: number; desconto_alimentacao: number; desconto_outros: number; observacao: string | null; total: number; pago_em: string | null;
};

export default async function Folha({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir("admin", "contador");
  const p = await searchParams;
  const mes = mesDaUrl(p.mes);
  const admin = s.papel === "admin";

  const supabase = await criarCliente();
  const anterior = mesAnterior(mes);
  const [{ data: f }, { data: l }, { count: nAnterior }] = await Promise.all([
    supabase.from("funcionarios").select("id, nome, setor, funcao, salario_base, ativo, data_admissao, data_saida").is("excluido_em", null).order("ativo", { ascending: false }).order("nome"),
    supabase.from("folha").select("id, funcionario_id, descricao, salario, hora_extra, outros, diarias, desconto_alimentacao, desconto_outros, observacao, total, pago_em").eq("competencia", `${mes}-01`).is("excluido_em", null).order("id"),
    supabase.from("folha").select("id", { count: "exact", head: true }).eq("competencia", `${anterior}-01`).is("excluido_em", null),
  ]);
  const funcionarios = (f ?? []) as Func[];
  const nome = new Map(funcionarios.map((x) => [x.id, x.nome]));
  const pessoa = new Map(funcionarios.map((x) => [x.id, x]));
  // Quem trabalhou NESTE mês (pelas datas de admissão e saída), não quem está ativo hoje.
  const doMes = (id: number) => { const p = pessoa.get(id); return p ? trabalhaNoMes(p, mes) : true; };
  const saiuNoMes = (id: number) => { const p = pessoa.get(id); return p?.data_saida?.startsWith(mes) ? p.data_saida : null; };
  // Em ordem de nome, para conferir com a lista do banco/contador.
  const lancamentos = ((l ?? []) as Lanc[]).sort((a, b) => (nome.get(a.funcionario_id) ?? "").localeCompare(nome.get(b.funcionario_id) ?? "", "pt-BR") || a.id - b.id);
  // Valor a pagar de cada linha: calculado pelo banco (salário + hora extra + gratificação + diárias − descontos).
  const totalDe = (x: Lanc) => Number(x.total);
  const descontosDe = (x: Lanc) => Number(x.desconto_alimentacao) + Number(x.desconto_outros);
  const total = lancamentos.reduce((a, x) => a + totalDe(x), 0);
  const somar = (c: keyof Lanc) => lancamentos.reduce((a, x) => a + Number(x[c] ?? 0), 0);
  const soma = {
    salario: somar("salario"), hora_extra: somar("hora_extra"), outros: somar("outros"), diarias: somar("diarias"),
    desconto_alimentacao: somar("desconto_alimentacao"), desconto_outros: somar("desconto_outros"),
  };
  const temHoraExtra = soma.hora_extra > 0;
  // Conferência com a equipe: quem está na folha mas saiu, e quem está ativo mas não está na folha.
  const naFolha = new Set(lancamentos.map((x) => x.funcionario_id));
  const inativosNaFolha = [...new Set(lancamentos.filter((x) => !doMes(x.funcionario_id)).map((x) => nome.get(x.funcionario_id)))];
  const ativosForaDaFolha = funcionarios.filter((x) => trabalhaNoMes(x, mes) && !naFolha.has(x.id)).map((x) => x.nome);
  const equipeDoMes = funcionarios.filter((x) => trabalhaNoMes(x, mes));
  const editarLanc = p.editar ? lancamentos.find((x) => x.id === Number(p.editar)) : undefined;
  const editarFunc = p.funcionario ? funcionarios.find((x) => x.id === Number(p.funcionario)) : undefined;
  const ativos = funcionarios.filter((x) => x.ativo);
  const aPagar = lancamentos.filter((x) => !x.pago_em);
  const totalAPagar = aPagar.reduce((a, x) => a + totalDe(x), 0);

  return (
    <>
      <Titulo titulo="Funcionários e folha" sub="Só o administrador e o contador veem esta tela">
        <SeletorMes mes={mes} caminho="/folha" />
        <BotaoExportar query={`mes=${mes}`} />
      </Titulo>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl bg-agua-900 p-5 text-white">
          <p className="text-sm font-medium text-white/55">Folha do mês</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(total)}</p>
          <p className="mt-1 text-xs text-white/60">{lancamentos.length === 0 ? "" : totalAPagar > 0 ? `${brl(totalAPagar)} ainda a pagar` : "Tudo pago"}</p>
        </div>
        <div className="cartao p-5">
          <p className="text-sm font-medium text-agua-900/55">Pessoas na folha</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight text-agua-900">{naFolha.size}</p>
          {lancamentos.length !== naFolha.size && <p className="mt-1 text-xs text-agua-900/55">{lancamentos.length} lançamentos (alguém tem mais de um)</p>}
        </div>
        <div className="cartao p-5">
          <p className="text-sm font-medium text-agua-900/55">Equipe em {mesLongo(mes).split(" ")[0]}</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight text-agua-900">{equipeDoMes.length}</p>
          <p className="mt-1 text-xs text-agua-900/55">{ativos.length} na equipe hoje</p>
        </div>
      </div>

      {admin && lancamentos.length === 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sol-400/40 bg-sol-400/10 px-4 py-3 text-sm">
          <span>A folha de {mesLongo(mes)} está vazia. Entram só as {equipeDoMes.length} pessoas que trabalham neste mês.</span>
          <div className="flex flex-wrap gap-2">
            {(nAnterior ?? 0) > 0 && (
              <BotaoAcao acao={gerarFolha} campos={{ mes, modo: "anterior" }} rotulo={`Copiar de ${mesLongo(anterior).split(" ")[0]}`} className="botao" />
            )}
            <BotaoAcao acao={gerarFolha} campos={{ mes, modo: "base" }} rotulo="Usar o salário-base" className="botao-sec" />
          </div>
        </div>
      )}

      {admin && aPagar.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sol-400/12 px-4 py-3 text-sm">
          <span>{aPagar.length} {aPagar.length === 1 ? "pessoa ainda a pagar" : "pessoas ainda a pagar"} nesta folha ({brl(totalAPagar)}).</span>
          <BotaoAcao acao={pagarFolhaDoMes} campos={{ mes }} rotulo="Marcar a folha como paga" className="botao-sec" confirmar="Marcar como paga toda a folha deste mês que ainda está a pagar?" />
        </div>
      )}

      {lancamentos.length > 0 && (inativosNaFolha.length > 0 || ativosForaDaFolha.length > 0) && (
        <div className="mb-6 rounded-2xl border border-sol-400/40 bg-sol-400/10 px-4 py-3 text-sm">
          <p className="font-medium">Confira antes de fechar a folha</p>
          {inativosNaFolha.length > 0 && <p className="mt-1">Estão na folha, mas <b>não trabalhavam neste mês</b> (inativos ou com saída antes dele): {inativosNaFolha.join(", ")}.</p>}
          {ativosForaDaFolha.length > 0 && <p className="mt-1">Trabalharam neste mês, mas estão <b>fora desta folha</b>: {ativosForaDaFolha.join(", ")}.</p>}
        </div>
      )}

      <div className="grid gap-6">
        <section className="space-y-6">
          {admin && (
            <div id="lancar" className={`cartao scroll-mt-6 p-5 ${editarLanc ? "ring-2 ring-agua-500" : ""}`}>
              <h2 className={`font-semibold text-agua-900 ${editarLanc ? "" : "mb-3"}`}>{editarLanc ? `Editando os valores de ${nome.get(editarLanc.funcionario_id)} em ${mesLongo(mes).split(" ")[0]}` : "Lançar na folha"}</h2>
              {editarLanc && (
                <p className="mb-3 mt-0.5 text-xs text-agua-900/55">
                  Aqui muda só este mês. Nome, função e datas ficam no cadastro:{" "}
                  <Link href={`/folha?mes=${mes}&funcionario=${editarLanc.funcionario_id}#cadastro`} className="font-medium text-agua-600 underline">editar cadastro de {nome.get(editarLanc.funcionario_id)}</Link>
                </p>
              )}
              <Formulario acao={salvarLancamento} chave={editarLanc ? JSON.stringify(editarLanc) : "novo"} limparAoSalvar={!editarLanc}>
                {editarLanc && <input type="hidden" name="id" value={editarLanc.id} />}
                <input type="hidden" name="competencia" value={mes} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className="rotulo">Funcionário</label>
                    <select name="funcionario_id" required defaultValue={editarLanc?.funcionario_id ?? ""} className="campo">
                      <option value="" disabled>Escolha…</option>
                      {funcionarios.map((x) => <option key={x.id} value={x.id}>{x.nome}{x.ativo ? "" : " (inativo)"}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="rotulo">Salário (R$)</label>
                    <input name="salario" inputMode="decimal" required defaultValue={editarLanc?.salario ?? ""} className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Gratificação / bônus (R$)</label>
                    <input name="outros" inputMode="decimal" defaultValue={editarLanc?.outros || ""} className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Diárias (R$)</label>
                    <input name="diarias" inputMode="decimal" defaultValue={editarLanc?.diarias || ""} className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Hora extra (R$)</label>
                    <input name="hora_extra" inputMode="decimal" defaultValue={editarLanc?.hora_extra || ""} className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Descontos diversos (R$)</label>
                    <input name="desconto_outros" inputMode="decimal" defaultValue={editarLanc?.desconto_outros || ""} className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Desconto alimentação (R$)</label>
                    <input name="desconto_alimentacao" inputMode="decimal" defaultValue={editarLanc?.desconto_alimentacao || ""} className="campo num" />
                  </div>
                  <label className="flex items-center gap-2 self-end pb-3 text-sm">
                    <input type="checkbox" name="paga" defaultChecked={Boolean(editarLanc?.pago_em)} className="h-4 w-4 accent-agua-600" /> Já foi paga
                  </label>
                  <div className="sm:col-span-2">
                    <label className="rotulo">Motivo da gratificação ou do desconto</label>
                    <input name="observacao" maxLength={300} defaultValue={editarLanc?.observacao ?? ""} placeholder="ex.: vale de R$ 150 em 12/12; bônus pelo evento do dia 20" className="campo" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="rotulo">Descrição (setor · função)</label>
                    <input name="descricao" maxLength={120} defaultValue={editarLanc?.descricao ?? ""} className="campo" />
                  </div>
                </div>
              </Formulario>
              {editarLanc && (<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/5 pt-4"><Link href={`/folha?mes=${mes}`} className="botao-sec">Cancelar edição</Link><BotaoRemover acao={removerLancamento} id={editarLanc.id} rotulo="Excluir este lançamento" /></div>)}
            </div>
          )}

          <div className="cartao overflow-x-auto">
            <ul className="divide-y divide-black/5 lg:hidden">
              {lancamentos.map((x) => (
                <li key={x.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{nome.get(x.funcionario_id)}</p>
                      {x.descricao && <p className="truncate text-xs text-agua-900/55">{x.descricao}</p>}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {!x.pago_em && <span className="rounded-full bg-sol-400/15 px-2 py-0.5 text-[11px] font-medium">A pagar</span>}
                        {!doMes(x.funcionario_id) && <span className="rounded-full bg-coral-500/10 px-2 py-0.5 text-[11px] font-medium text-coral-600">fora da equipe neste mês</span>}
                        {saiuNoMes(x.funcionario_id) && <span className="rounded-full bg-areia-200 px-2 py-0.5 text-[11px] font-medium">saiu em {dataBR(saiuNoMes(x.funcionario_id)!).slice(0, 5)}</span>}
                      </div>
                    </div>
                    <p className="num shrink-0 font-semibold">{brl(totalDe(x))}</p>
                  </div>
                  <Detalhe x={x} />
                  {admin && (
                    <div className="mt-3 flex items-center gap-2">
                      <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/folha?mes=${mes}&editar=${x.id}#lancar`}>Editar valores</Link>
                      <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/folha?mes=${mes}&funcionario=${x.funcionario_id}#cadastro`}>Cadastro</Link>
                      <BotaoRemover acao={removerLancamento} id={x.id} />
                    </div>
                  )}
                </li>
              ))}
              {lancamentos.length > 0 && (
                <li className="px-5 py-4">
                  <div className="flex items-baseline justify-between font-semibold">
                    <span>Total ({lancamentos.length})</span>
                    <span className="num">{brl(total)}</span>
                  </div>
                  <dl className="num mt-2 space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-agua-900/60">Salários</dt><dd className="font-medium">{brl(soma.salario)}</dd></div>
                    {soma.hora_extra > 0 && <div className="flex justify-between"><dt className="text-agua-900/60">Horas extras</dt><dd className="font-medium">{brl(soma.hora_extra)}</dd></div>}
                    {soma.outros > 0 && <div className="flex justify-between"><dt className="text-agua-900/60">Gratificações</dt><dd className="font-medium">{brl(soma.outros)}</dd></div>}
                    {soma.diarias > 0 && <div className="flex justify-between"><dt className="text-agua-900/60">Diárias</dt><dd className="font-medium">{brl(soma.diarias)}</dd></div>}
                    {soma.desconto_alimentacao > 0 && <div className="flex justify-between"><dt className="text-agua-900/60">Desc. alimentação</dt><dd className="font-medium text-coral-600">−{brl(soma.desconto_alimentacao)}</dd></div>}
                    {soma.desconto_outros > 0 && <div className="flex justify-between"><dt className="text-agua-900/60">Descontos diversos</dt><dd className="font-medium text-coral-600">−{brl(soma.desconto_outros)}</dd></div>}
                    {totalAPagar > 0 && totalAPagar < total && <div className="flex justify-between"><dt className="text-agua-900/60">Já pago</dt><dd className="font-medium">{brl(total - totalAPagar)}</dd></div>}
                    {totalAPagar > 0 && <div className="flex justify-between"><dt className="text-agua-900/60">A pagar</dt><dd className="font-medium text-sol-500">{brl(totalAPagar)}</dd></div>}
                  </dl>
                </li>
              )}
            </ul>
            <table className="tabela num hidden lg:table max-xl:[&_td]:px-2.5 max-xl:[&_th]:px-2.5">
              <thead>
                <tr>
                  <th>Funcionário</th><th className="text-right">Salário</th>{temHoraExtra && <th className="text-right">H. extra</th>}
                  <th className="text-right">Gratificação</th><th className="text-right">Diárias</th><th className="text-right">Descontos</th>
                  <th className="text-right">A pagar</th>{admin && <th className="w-px" />}
                </tr>
              </thead>
              <tbody>
                {lancamentos.map((x) => (
                  <tr key={x.id}>
                    <td className="max-w-[240px] max-xl:max-w-[180px]">
                      <p className="flex flex-wrap items-center gap-1.5 font-medium">
                        {admin ? (
                          <Link href={`/folha?mes=${mes}&funcionario=${x.funcionario_id}#cadastro`} title="Editar o cadastro (nome, função, datas)" className="hover:text-agua-600 hover:underline">{nome.get(x.funcionario_id)}</Link>
                        ) : nome.get(x.funcionario_id)}
                        {!x.pago_em && <span className="rounded-full bg-sol-400/15 px-2 py-0.5 text-[11px] font-medium">A pagar</span>}
                        {!doMes(x.funcionario_id) && <span className="rounded-full bg-coral-500/10 px-2 py-0.5 text-[11px] font-medium text-coral-600">fora da equipe neste mês</span>}
                        {saiuNoMes(x.funcionario_id) && <span className="rounded-full bg-areia-200 px-2 py-0.5 text-[11px] font-medium">saiu em {dataBR(saiuNoMes(x.funcionario_id)!).slice(0, 5)}</span>}
                      </p>
                      {x.descricao && <p className="truncate text-xs text-agua-900/55" title={x.descricao}>{x.descricao}</p>}
                      {x.observacao && <p className="text-xs text-agua-600" title={x.observacao}>Motivo: {x.observacao}</p>}
                    </td>
                    <td className="text-right">{brl(x.salario)}</td>
                    {temHoraExtra && <td className="text-right">{Number(x.hora_extra) ? brl(x.hora_extra) : "—"}</td>}
                    <td className="text-right">{Number(x.outros) ? brl(x.outros) : "—"}</td>
                    <td className="text-right">{Number(x.diarias) ? brl(x.diarias) : "—"}</td>
                    <td className="text-right" title={descontosDe(x) ? `Alimentação ${brl(x.desconto_alimentacao)} · Diversos ${brl(x.desconto_outros)}` : undefined}>
                      {descontosDe(x) ? <span className="text-coral-600">−{brl(descontosDe(x))}</span> : "—"}
                    </td>
                    <td className="text-right font-semibold">{brl(totalDe(x))}</td>
                    {admin && (
                      <td className="whitespace-nowrap text-right">
                        <div className="flex justify-end gap-1">
                          <Link className="botao-perigo !px-2 !text-agua-600 hover:!bg-agua-50" href={`/folha?mes=${mes}&editar=${x.id}#lancar`}>Editar valores</Link>
                          <span className="max-xl:hidden"><BotaoRemover acao={removerLancamento} id={x.id} /></span>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              {lancamentos.length > 0 && (
                <tfoot>
                  <tr className="font-semibold">
                    <td>Total ({lancamentos.length})</td>
                    <td className="text-right">{brl(soma.salario)}</td>
                    {temHoraExtra && <td className="text-right">{brl(soma.hora_extra)}</td>}
                    <td className="text-right">{soma.outros ? brl(soma.outros) : "—"}</td>
                    <td className="text-right">{soma.diarias ? brl(soma.diarias) : "—"}</td>
                    <td className="text-right">{soma.desconto_alimentacao + soma.desconto_outros ? <span className="text-coral-600">−{brl(soma.desconto_alimentacao + soma.desconto_outros)}</span> : "—"}</td>
                    <td className="text-right">{brl(total)}</td>
                    {admin && <td />}
                  </tr>
                  {totalAPagar > 0 && (
                    <tr className="text-sm">
                      <td colSpan={temHoraExtra ? 6 : 5} className="text-right text-agua-900/60">{totalAPagar < total ? `Já pago ${brl(total - totalAPagar)} · ` : ""}Ainda a pagar</td>
                      <td className="text-right font-semibold text-sol-500">{brl(totalAPagar)}</td>
                      {admin && <td />}
                    </tr>
                  )}
                </tfoot>
              )}
            </table>
            {lancamentos.length === 0 && <Vazio>Nenhum lançamento de folha neste mês.</Vazio>}
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {admin && (
            <div id="cadastro" className={`cartao scroll-mt-6 p-5 ${editarFunc ? "ring-2 ring-agua-500" : ""}`}>
              <h2 className="font-semibold text-agua-900">{editarFunc ? `Editando o cadastro de ${editarFunc.nome}` : "Cadastrar funcionário"}</h2>
              <p className="mb-3 mt-0.5 text-xs text-agua-900/55">
                {editarFunc ? "Mude o nome, a função, o salário-base ou as datas e toque em Salvar. Vale para todos os meses." : "Nome completo, função e salário-base de quem entra na equipe."}
              </p>
              <Formulario acao={salvarFuncionario} chave={editarFunc ? JSON.stringify(editarFunc) : "novo"} limparAoSalvar={!editarFunc}>
                {editarFunc && <input type="hidden" name="id" value={editarFunc.id} />}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="rotulo">Nome completo</label>
                    <input name="nome" required maxLength={120} defaultValue={editarFunc?.nome ?? ""} autoFocus={Boolean(editarFunc)} className="campo" />
                  </div>
                  <div>
                    <label className="rotulo">Setor</label>
                    <input name="setor" maxLength={60} defaultValue={editarFunc?.setor ?? ""} className="campo" />
                  </div>
                  <div>
                    <label className="rotulo">Função</label>
                    <input name="funcao" maxLength={60} defaultValue={editarFunc?.funcao ?? ""} className="campo" />
                  </div>
                  <div>
                    <label className="rotulo">Salário-base (R$)</label>
                    <input name="salario_base" inputMode="decimal" defaultValue={editarFunc?.salario_base ?? ""} className="campo num" />
                  </div>
                  <label className="flex items-center gap-2 self-end pb-2 text-sm">
                    <input type="checkbox" name="ativo" defaultChecked={editarFunc?.ativo ?? true} className="h-4 w-4 accent-agua-600" /> Ativo
                  </label>
                  <div>
                    <label className="rotulo">Admissão</label>
                    <input type="date" name="data_admissao" defaultValue={editarFunc?.data_admissao ?? ""} className="campo" />
                  </div>
                  <div>
                    <label className="rotulo">Saída (desligamento)</label>
                    <input type="date" name="data_saida" defaultValue={editarFunc?.data_saida ?? ""} className="campo" />
                  </div>
                  <p className="text-xs text-agua-900/55 sm:col-span-2">
                    Saída = último dia de trabalho. A pessoa continua nas folhas dos meses em que trabalhou e não entra nas próximas.
                  </p>
                </div>
              </Formulario>
              {editarFunc && <Link href={`/folha?mes=${mes}#equipe`} className="botao-sec mt-3 inline-flex">Cancelar</Link>}
            </div>
          )}
          <div id="equipe" className="cartao scroll-mt-6 overflow-x-auto">
            <h2 className="px-5 pt-4 font-semibold text-agua-900">Equipe</h2>
            <p className="px-5 text-xs text-agua-900/55">Cadastro dos funcionários. Para corrigir o nome, toque em Editar cadastro.</p>
            <ul className="mt-2 divide-y divide-black/5">
              {funcionarios.map((x) => (
                <li key={x.id} className={`flex items-center justify-between gap-3 px-5 py-3.5 ${editarFunc?.id === x.id ? "bg-agua-50" : ""} ${x.ativo ? "" : "opacity-50"}`}>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{x.nome}</p>
                    <p className="truncate text-xs text-agua-900/55">{[x.setor, x.funcao].filter(Boolean).join(" · ")}</p>
                    {(x.data_admissao || x.data_saida) && (
                      <p className={`text-[11px] ${x.data_saida ? "text-coral-600" : "text-agua-900/45"}`}>
                        {x.data_admissao ? `desde ${dataBR(x.data_admissao)}` : ""}{x.data_admissao && x.data_saida ? " · " : ""}{x.data_saida ? `saiu em ${dataBR(x.data_saida)}` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="num text-sm">{x.salario_base ? brl(x.salario_base) : "—"}</span>
                    {admin && <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/folha?mes=${mes}&funcionario=${x.id}#cadastro`}>Editar cadastro</Link>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-2"><Aviso>Funcionário que saiu: em Editar cadastro, preencha a data de saída. Ele continua nas folhas dos meses em que trabalhou e não entra nas próximas. Nada do mês passado muda.</Aviso></div>
        </section>
      </div>
    </>
  );
}

/** Linha do celular: o que compõe o valor e o motivo. */
function Detalhe({ x }: { x: { salario: number; hora_extra: number; outros: number; diarias: number; desconto_alimentacao: number; desconto_outros: number; observacao: string | null } }) {
  const partes = [
    Number(x.hora_extra) > 0 && `Hora extra ${brl(x.hora_extra)}`,
    Number(x.outros) > 0 && `Gratificação ${brl(x.outros)}`,
    Number(x.diarias) > 0 && `Diárias ${brl(x.diarias)}`,
    Number(x.desconto_alimentacao) > 0 && `Desc. alimentação −${brl(x.desconto_alimentacao)}`,
    Number(x.desconto_outros) > 0 && `Desc. diversos −${brl(x.desconto_outros)}`,
  ].filter(Boolean);
  if (!partes.length && !x.observacao) return null;
  return (
    <div className="mt-1 text-xs">
      {partes.length > 0 && <p className="num text-agua-900/55">Salário {brl(x.salario)} · {partes.join(" · ")}</p>}
      {x.observacao && <p className="text-agua-600">Motivo: {x.observacao}</p>}
    </div>
  );
}
