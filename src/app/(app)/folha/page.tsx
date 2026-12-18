import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, mesDaUrl } from "@/lib/formato";
import { Aviso, BotaoExportar, SeletorMes, Titulo, Vazio } from "@/components/ui";
import { BotaoAcao, BotaoRemover, Formulario } from "@/components/formularios";
import { gerarFolha, pagarFolhaDoMes, removerLancamento, salvarFuncionario, salvarLancamento } from "./actions";

export const metadata = { title: "Funcionários e folha" };

type Func = { id: number; nome: string; setor: string | null; funcao: string | null; salario_base: number | null; ativo: boolean };
type Lanc = { id: number; funcionario_id: number; descricao: string | null; salario: number; hora_extra: number; outros: number; pago_em: string | null };

export default async function Folha({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir("admin", "contador");
  const p = await searchParams;
  const mes = mesDaUrl(p.mes);
  const admin = s.papel === "admin";

  const supabase = await criarCliente();
  const [{ data: f }, { data: l }] = await Promise.all([
    supabase.from("funcionarios").select("id, nome, setor, funcao, salario_base, ativo").is("excluido_em", null).order("ativo", { ascending: false }).order("nome"),
    supabase.from("folha").select("id, funcionario_id, descricao, salario, hora_extra, outros, pago_em").eq("competencia", `${mes}-01`).is("excluido_em", null).order("id"),
  ]);
  const funcionarios = (f ?? []) as Func[];
  const lancamentos = (l ?? []) as Lanc[];
  const nome = new Map(funcionarios.map((x) => [x.id, x.nome]));
  const total = lancamentos.reduce((a, x) => a + Number(x.salario) + Number(x.hora_extra) + Number(x.outros), 0);
  const editarLanc = p.editar ? lancamentos.find((x) => x.id === Number(p.editar)) : undefined;
  const editarFunc = p.funcionario ? funcionarios.find((x) => x.id === Number(p.funcionario)) : undefined;
  const ativos = funcionarios.filter((x) => x.ativo);
  const aPagar = lancamentos.filter((x) => !x.pago_em);
  const totalAPagar = aPagar.reduce((a, x) => a + Number(x.salario) + Number(x.hora_extra) + Number(x.outros), 0);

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
          <p className="num mt-1 text-2xl font-semibold tracking-tight text-agua-900">{new Set(lancamentos.map((x) => x.funcionario_id)).size}</p>
        </div>
        <div className="cartao p-5">
          <p className="text-sm font-medium text-agua-900/55">Funcionários ativos</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight text-agua-900">{ativos.length}</p>
        </div>
      </div>

      {admin && lancamentos.length === 0 && (
        <form action={gerarFolha} className="mb-6">
          <input type="hidden" name="mes" value={mes} />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sol-400/40 bg-sol-400/10 px-4 py-3 text-sm">
            <span>A folha deste mês está vazia.</span>
            <button className="botao-sec">Gerar com os {ativos.length} ativos e o salário-base</button>
          </div>
        </form>
      )}

      {admin && aPagar.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sol-400/12 px-4 py-3 text-sm">
          <span>{aPagar.length} {aPagar.length === 1 ? "pessoa ainda a pagar" : "pessoas ainda a pagar"} nesta folha ({brl(totalAPagar)}).</span>
          <BotaoAcao acao={pagarFolhaDoMes} campos={{ mes }} rotulo="Marcar a folha como paga" className="botao-sec" confirmar="Marcar como paga toda a folha deste mês que ainda está a pagar?" />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <section className="space-y-6">
          {admin && (
            <div className="cartao p-5">
              <h2 className="mb-3 font-semibold text-agua-900">{editarLanc ? "Editar lançamento" : "Lançar na folha"}</h2>
              <Formulario acao={salvarLancamento} chave={editarLanc ? JSON.stringify(editarLanc) : "novo"} limparAoSalvar={!editarLanc}>
                {editarLanc && <input type="hidden" name="id" value={editarLanc.id} />}
                <input type="hidden" name="competencia" value={mes} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
                    <label className="rotulo">Hora extra (R$)</label>
                    <input name="hora_extra" inputMode="decimal" defaultValue={editarLanc?.hora_extra || ""} className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Outros (R$)</label>
                    <input name="outros" inputMode="decimal" defaultValue={editarLanc?.outros || ""} placeholder="gratificação…" className="campo num" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="rotulo">Descrição</label>
                    <input name="descricao" maxLength={120} defaultValue={editarLanc?.descricao ?? ""} className="campo" />
                  </div>
                  <label className="flex items-center gap-2 self-end pb-3 text-sm">
                    <input type="checkbox" name="paga" defaultChecked={Boolean(editarLanc?.pago_em)} className="h-4 w-4 accent-agua-600" /> Já foi paga
                  </label>
                </div>
              </Formulario>
              {editarLanc && (<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/5 pt-4"><Link href={`/folha?mes=${mes}`} className="botao-sec">Cancelar edição</Link><BotaoRemover acao={removerLancamento} id={editarLanc.id} rotulo="Excluir este lançamento" /></div>)}
            </div>
          )}

          <div className="cartao overflow-x-auto">
            <ul className="divide-y divide-black/5 md:hidden">
              {lancamentos.map((x) => (
                <li key={x.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{nome.get(x.funcionario_id)}</p>
                      {x.descricao && <p className="truncate text-xs text-agua-900/55">{x.descricao}</p>}
                      {!x.pago_em && <span className="mt-1 inline-block rounded-full bg-sol-400/15 px-2 py-0.5 text-[11px] font-medium">A pagar</span>}
                    </div>
                    <p className="num shrink-0 font-semibold">{brl(Number(x.salario) + Number(x.hora_extra) + Number(x.outros))}</p>
                  </div>
                  {(Number(x.hora_extra) > 0 || Number(x.outros) > 0) && (
                    <p className="num mt-1 text-xs text-agua-900/55">
                      Salário {brl(x.salario)}{Number(x.hora_extra) > 0 ? ` · Hora extra ${brl(x.hora_extra)}` : ""}{Number(x.outros) > 0 ? ` · Outros ${brl(x.outros)}` : ""}
                    </p>
                  )}
                  {admin && (
                    <div className="mt-3 flex items-center gap-2">
                      <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/folha?mes=${mes}&editar=${x.id}`}>Editar</Link>
                      <BotaoRemover acao={removerLancamento} id={x.id} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <table className="tabela num hidden md:table">
              <thead><tr><th>Funcionário</th><th>Descrição</th><th className="text-right">Salário</th><th className="text-right">H. extra</th><th className="text-right">Outros</th><th /></tr></thead>
              <tbody>
                {lancamentos.map((x) => (
                  <tr key={x.id}>
                    <td className="font-medium">{nome.get(x.funcionario_id)}{!x.pago_em && <span className="ml-2 rounded-full bg-sol-400/15 px-2 py-0.5 text-[11px] font-medium">A pagar</span>}</td>
                    <td className="text-xs text-agua-900/60">{x.descricao}</td>
                    <td className="text-right">{brl(x.salario)}</td>
                    <td className="text-right">{Number(x.hora_extra) ? brl(x.hora_extra) : "—"}</td>
                    <td className="text-right">{Number(x.outros) ? brl(x.outros) : "—"}</td>
                    <td className="whitespace-nowrap text-right">
                      {admin && (
                        <div className="flex justify-end gap-1">
                          <Link className="botao-perigo !text-agua-600 hover:!bg-agua-50" href={`/folha?mes=${mes}&editar=${x.id}`}>Editar</Link>
                          <BotaoRemover acao={removerLancamento} id={x.id} />
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lancamentos.length === 0 && <Vazio>Nenhum lançamento de folha neste mês.</Vazio>}
          </div>
        </section>

        <section className="space-y-6">
          {admin && (
            <div className="cartao p-5">
              <h2 className="mb-3 font-semibold text-agua-900">{editarFunc ? `Editar ${editarFunc.nome}` : "Novo funcionário"}</h2>
              <Formulario acao={salvarFuncionario} chave={editarFunc ? JSON.stringify(editarFunc) : "novo"} limparAoSalvar={!editarFunc}>
                {editarFunc && <input type="hidden" name="id" value={editarFunc.id} />}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="rotulo">Nome</label>
                    <input name="nome" required maxLength={120} defaultValue={editarFunc?.nome ?? ""} className="campo" />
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
                </div>
              </Formulario>
              {editarFunc && <Link href={`/folha?mes=${mes}`} className="mt-2 inline-block text-xs text-agua-600 underline">Cancelar edição</Link>}
            </div>
          )}
          <div className="cartao overflow-x-auto">
            <h2 className="px-4 pt-4 font-semibold text-agua-900">Equipe</h2>
            <ul className="mt-2 divide-y divide-black/5">
              {funcionarios.map((x) => (
                <li key={x.id} className={`flex items-center justify-between gap-3 px-5 py-3.5 ${x.ativo ? "" : "opacity-50"}`}>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{x.nome}</p>
                    <p className="truncate text-xs text-agua-900/55">{[x.setor, x.funcao].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="num text-sm">{x.salario_base ? brl(x.salario_base) : "—"}</span>
                    {admin && <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/folha?mes=${mes}&funcionario=${x.id}`}>Editar</Link>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <Aviso>Funcionário que saiu: desmarque &quot;Ativo&quot;. O histórico de folha dele continua guardado.</Aviso>
        </section>
      </div>
    </>
  );
}
