import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, dataBR, fimDoMes, hojeISO, mesAtualISO, mesDaUrl, mesLongo } from "@/lib/formato";
import { GRUPOS, NOME_GRUPO, UNIDADES, plural } from "@/lib/categorias";
import { SeletorMes, Titulo, Vazio } from "@/components/ui";
import { BotaoRemover, Formulario } from "@/components/formularios";
import { lancarEntrada, removerMovimento, salvarProduto, salvarSaidas } from "./actions";

export const metadata = { title: "Estoque" };

type Grupo = (typeof GRUPOS)[number];
type Produto = { id: number; nome: string; grupo: Grupo; unidade: string; preco_venda: number | null; ativo: boolean };
type Mov = { id: number; produto_id: number; competencia: string; data: string | null; tipo: "entrada" | "saida"; quantidade: number; valor_unitario: number | null; observacao: string | null };

const n = (v: unknown) => Number(v ?? 0);
const qtdBR = (q: number) => q.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

export default async function Estoque({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir("admin", "gerente", "contador");
  const podeEditar = s.papel !== "contador";
  const p = await searchParams;
  const mes = mesDaUrl(p.mes);
  const competencia = `${mes}-01`;
  const grupo: Grupo | "todos" = p.grupo === "todos" ? "todos" : GRUPOS.includes(p.grupo as Grupo) ? (p.grupo as Grupo) : "bebida";

  const supabase = await criarCliente();
  const [{ data: pr }, { data: mv }] = await Promise.all([
    supabase.from("produtos").select("id, nome, grupo, unidade, preco_venda, ativo").is("excluido_em", null).order("nome"),
    supabase.from("estoque_movimentos").select("id, produto_id, competencia, data, tipo, quantidade, valor_unitario, observacao").is("excluido_em", null).lte("competencia", competencia).order("data", { ascending: false, nullsFirst: false }).limit(20000),
  ]);
  const produtos = ((pr ?? []) as Produto[]).filter((x) => grupo === "todos" || x.grupo === grupo);
  const movs = (mv ?? []) as Mov[];
  const editarProduto = p.produto ? ((pr ?? []) as Produto[]).find((x) => x.id === Number(p.produto)) : undefined;

  // ---------- conta de cada produto no mês
  const linhas = produtos.map((prod) => {
    const meus = movs.filter((m) => m.produto_id === prod.id);
    const antes = meus.filter((m) => m.competencia < competencia);
    const doMes = meus.filter((m) => m.competencia === competencia);
    const tinha = antes.reduce((a, m) => a + (m.tipo === "entrada" ? n(m.quantidade) : -n(m.quantidade)), 0);
    const entradas = doMes.filter((m) => m.tipo === "entrada");
    const saida = doMes.find((m) => m.tipo === "saida");
    const entrou = entradas.reduce((a, m) => a + n(m.quantidade), 0);
    const custoEntrou = entradas.reduce((a, m) => a + n(m.quantidade) * n(m.valor_unitario), 0);
    const saiu = n(saida?.quantidade);
    const precoSaida = saida?.valor_unitario ?? prod.preco_venda;
    const vendido = saiu * n(precoSaida);
    // Custo médio de tudo o que já entrou até este mês (só compras com valor).
    const comValor = meus.filter((m) => m.tipo === "entrada" && m.valor_unitario !== null);
    const qtdValor = comValor.reduce((a, m) => a + n(m.quantidade), 0);
    const custoMedio = qtdValor ? comValor.reduce((a, m) => a + n(m.quantidade) * n(m.valor_unitario), 0) / qtdValor : 0;
    const lucro = saiu && precoSaida !== null && custoMedio ? vendido - saiu * custoMedio : null;
    return { prod, tinha, entrou, compras: entradas.length, custoEntrou, saiu, saida, precoSaida, vendido, sobrou: tinha + entrou - saiu, custoMedio, lucro };
  });
  const visiveis = linhas.filter((l) => l.prod.ativo || l.entrou || l.saiu || l.tinha);
  const repetidas = visiveis.filter((l) => l.compras >= 3);
  const tot = {
    comprado: visiveis.reduce((a, l) => a + l.custoEntrou, 0),
    vendido: visiveis.reduce((a, l) => a + l.vendido, 0),
    lucro: visiveis.reduce((a, l) => a + (l.lucro ?? 0), 0),
  };
  const entradasMes = movs.filter((m) => m.tipo === "entrada" && m.competencia === competencia && produtos.some((x) => x.id === m.produto_id));
  const nome = new Map(((pr ?? []) as Produto[]).map((x) => [x.id, x]));
  const q = (extra: Record<string, string>) => `/estoque?${new URLSearchParams({ mes, grupo, ...extra })}`;
  const dataPadrao = mes === mesAtualISO() ? hojeISO() : fimDoMes(mes);

  return (
    <>
      <Titulo titulo="Estoque" sub="O que foi comprado e o que saiu, produto por produto">
        <SeletorMes mes={mes} caminho={`/estoque`} extra={{ grupo }} />
      </Titulo>

      <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
        {[...GRUPOS, "todos" as const].map((g) => (
          <Link key={g} href={`/estoque?mes=${mes}&grupo=${g}`} className={`rounded-full px-3 py-1 ${grupo === g ? "bg-agua-600 text-white" : "bg-areia-100 text-agua-800 hover:bg-areia-200"}`}>
            {g === "todos" ? "Todos" : NOME_GRUPO[g]}
          </Link>
        ))}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl bg-areia-100 p-5">
          <p className="text-sm font-medium text-agua-900/55">Comprado no mês</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(tot.comprado)}</p>
        </div>
        <div className="rounded-3xl bg-areia-100 p-5">
          <p className="text-sm font-medium text-agua-900/55">Vendido no mês</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(tot.vendido)}</p>
        </div>
        <div className={`rounded-3xl p-5 ${tot.lucro >= 0 ? "bg-verde-500/10" : "bg-coral-500/10"}`}>
          <p className="text-sm font-medium text-agua-900/55">Lucro sobre o que saiu</p>
          <p className={`num mt-1 text-2xl font-semibold tracking-tight ${tot.lucro >= 0 ? "text-verde-600" : "text-coral-600"}`}>{brl(tot.lucro)}</p>
        </div>
        <div className={`rounded-3xl p-5 ${repetidas.length ? "bg-sol-400/15" : "bg-areia-100"}`}>
          <p className="text-sm font-medium text-agua-900/55">Comprados 3 vezes ou mais</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight">{repetidas.length}</p>
          {repetidas.length > 0 && <p className="mt-1 truncate text-xs text-agua-900/60">{repetidas.map((l) => l.prod.nome).join(", ")}</p>}
        </div>
      </div>

      <section className="cartao mb-6 overflow-x-auto">
        <ul className="divide-y divide-black/5 md:hidden">
          {visiveis.map((l) => (
            <li key={l.prod.id} className="px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{l.prod.nome}</p>
                  <p className="text-xs text-agua-900/55">
                    Tinha {qtdBR(l.tinha)} · entrou {qtdBR(l.entrou)} · saiu {qtdBR(l.saiu)} · <b className={l.sobrou < 0 ? "text-coral-600" : ""}>sobrou {qtdBR(l.sobrou)}</b> {plural(l.prod.unidade, l.sobrou)}
                  </p>
                  {l.compras >= 3 && <span className="mt-1 inline-block rounded-full bg-sol-400/15 px-2 py-0.5 text-[11px] font-medium">comprado {l.compras}× no mês</span>}
                </div>
                <div className="shrink-0 text-right">
                  <p className={`num font-semibold ${l.lucro === null ? "text-agua-900/40" : l.lucro >= 0 ? "text-verde-600" : "text-coral-600"}`}>{l.lucro === null ? "—" : brl(l.lucro)}</p>
                  <p className="text-[11px] text-agua-900/45">lucro</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <table className="tabela num hidden md:table">
          <thead>
            <tr>
              <th>Produto</th><th className="text-right">Tinha</th><th className="text-right">Entrou</th><th className="text-right">Saiu</th><th className="text-right">Sobrou</th>
              <th className="text-right">Comprado</th><th className="text-right">Vendido</th><th className="text-right">Lucro</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l) => (
              <tr key={l.prod.id}>
                <td>
                  <span className="font-medium">{l.prod.nome}</span> <span className="text-xs text-agua-900/45">{l.prod.unidade}</span>
                  {l.compras >= 3 && <span className="ml-2 rounded-full bg-sol-400/15 px-2 py-0.5 text-[11px] font-medium">{l.compras}× no mês</span>}
                </td>
                <td className="text-right">{qtdBR(l.tinha)}</td>
                <td className="text-right">{l.entrou ? qtdBR(l.entrou) : "—"}</td>
                <td className="text-right">{l.saiu ? qtdBR(l.saiu) : "—"}</td>
                <td className={`text-right font-medium ${l.sobrou < 0 ? "text-coral-600" : ""}`}>{qtdBR(l.sobrou)}</td>
                <td className="text-right">{l.custoEntrou ? brl(l.custoEntrou) : "—"}</td>
                <td className="text-right">{l.vendido ? brl(l.vendido) : "—"}</td>
                <td className={`text-right font-semibold ${l.lucro === null ? "text-agua-900/40" : l.lucro >= 0 ? "text-verde-600" : "text-coral-600"}`}>{l.lucro === null ? "—" : brl(l.lucro)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 && <Vazio>Nenhum produto {grupo === "todos" ? "" : `em ${NOME_GRUPO[grupo].toLowerCase()} `}ainda. Cadastre ao lado.</Vazio>}
      </section>
      <p className="-mt-3 mb-6 px-1 text-xs text-agua-900/50">
        Sobrou negativo = saiu mais do que entrou (falta lançar compra ou a contagem está errada). O estoque é só controle: não muda o lucro do Painel, porque a compra já entra em Despesas.
      </p>

      {podeEditar && (
        <div className="grid gap-6 xl:grid-cols-3">
          {/* Compra */}
          <section className="cartao h-fit p-5">
            <h2 className="mb-1 font-semibold">Lançar compra (entrada)</h2>
            <p className="mb-3 text-xs text-agua-900/55">Informe o valor de cada unidade ou o total da compra.</p>
            <Formulario acao={lancarEntrada} rotuloBotao="Lançar compra">
              <div className="grid gap-3">
                <div>
                  <label className="rotulo">Produto</label>
                  <select name="produto_id" required defaultValue="" className="campo">
                    <option value="" disabled>Escolha…</option>
                    {produtos.filter((x) => x.ativo).map((x) => <option key={x.id} value={x.id}>{x.nome} ({x.unidade})</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="rotulo">Quantidade</label>
                    <input name="quantidade" inputMode="decimal" required className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Data</label>
                    <input type="date" name="data" required defaultValue={dataPadrao} className="campo" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="rotulo">Valor de cada (R$)</label>
                    <input name="valor_unitario" inputMode="decimal" className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">ou total (R$)</label>
                    <input name="valor_total" inputMode="decimal" className="campo num" />
                  </div>
                </div>
                <div>
                  <label className="rotulo">Observação</label>
                  <input name="observacao" maxLength={200} placeholder="fornecedor, nota…" className="campo" />
                </div>
              </div>
            </Formulario>

            {entradasMes.length > 0 && (
              <details className="mt-5 border-t border-black/5 pt-4">
                <summary className="cursor-pointer list-none text-sm font-medium text-agua-600">Compras lançadas em {mesLongo(mes)} ({entradasMes.length})</summary>
                <ul className="mt-2 divide-y divide-black/5 text-sm">
                  {entradasMes.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="min-w-0">
                        <span className="block truncate">{nome.get(m.produto_id)?.nome}</span>
                        <span className="text-xs text-agua-900/50">{m.data ? dataBR(m.data).slice(0, 5) : ""} · {qtdBR(n(m.quantidade))} × {m.valor_unitario === null ? "sem valor" : brl(m.valor_unitario)}{m.observacao ? ` · ${m.observacao}` : ""}</span>
                      </span>
                      <BotaoRemover acao={removerMovimento} id={m.id} />
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {/* Saídas do mês */}
          <section className="cartao h-fit p-5">
            <h2 className="mb-1 font-semibold">Saídas de {mesLongo(mes)}</h2>
            <p className="mb-3 text-xs text-agua-900/55">Quanto saiu no mês (do relatório do sistema de vendas). Garrafas de dose: quantas garrafas acabaram.</p>
            {produtos.filter((x) => x.ativo).length === 0 ? (
              <p className="text-sm text-agua-900/50">Cadastre os produtos primeiro.</p>
            ) : (
              <Formulario acao={salvarSaidas} rotuloBotao="Salvar saídas" limparAoSalvar={false} chave={JSON.stringify(linhas.map((l) => [l.prod.id, l.saiu, l.precoSaida]))}>
                <input type="hidden" name="mes" value={mes} />
                <div className="mb-1 grid grid-cols-[1fr_76px_96px] gap-2 text-[11px] font-medium text-agua-900/50">
                  <span>Produto</span><span>Saiu</span><span>Preço de venda</span>
                </div>
                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {linhas.filter((l) => l.prod.ativo).map((l) => (
                    <div key={l.prod.id} className="grid grid-cols-[1fr_76px_96px] items-center gap-2">
                      <span className="truncate text-sm" title={l.prod.nome}>{l.prod.nome} <span className="text-[11px] text-agua-900/45">{l.prod.unidade === "garrafa" ? "garrafas" : l.prod.unidade}</span></span>
                      <input name={`qtd_${l.prod.id}`} inputMode="decimal" defaultValue={l.saiu || ""} className="campo num !px-2 !py-1.5" aria-label={`Saiu de ${l.prod.nome}`} />
                      <input name={`preco_${l.prod.id}`} inputMode="decimal" defaultValue={l.precoSaida ?? ""} placeholder="R$" className="campo num !px-2 !py-1.5" aria-label={`Preço de venda de ${l.prod.nome}`} />
                    </div>
                  ))}
                </div>
              </Formulario>
            )}
          </section>

          {/* Produtos */}
          <section id="produto" className="cartao h-fit scroll-mt-24 p-5">
            <h2 className="mb-3 font-semibold">{editarProduto ? "Editar produto" : "Cadastrar produto"}</h2>
            <Formulario acao={salvarProduto} rotuloBotao={editarProduto ? "Salvar produto" : "Cadastrar"} limparAoSalvar={!editarProduto} chave={editarProduto ? JSON.stringify(editarProduto) : "novo"}>
              {editarProduto && <input type="hidden" name="id" value={editarProduto.id} />}
              <div className="grid gap-3">
                <div>
                  <label className="rotulo">Nome</label>
                  <input name="nome" required maxLength={80} defaultValue={editarProduto?.nome ?? ""} placeholder="Budweiser long neck, Pitu…" className="campo" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="rotulo">Grupo</label>
                    <select name="grupo" defaultValue={editarProduto?.grupo ?? (grupo === "todos" ? "bebida" : grupo)} className="campo">
                      {GRUPOS.map((g) => <option key={g} value={g}>{NOME_GRUPO[g]}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="rotulo">Conta por</label>
                    <select name="unidade" defaultValue={editarProduto?.unidade ?? "unidade"} className="campo">
                      {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="rotulo">Preço de venda de cada (R$)</label>
                  <input name="preco_venda" inputMode="decimal" defaultValue={editarProduto?.preco_venda ?? ""} className="campo num" />
                  <p className="mt-1 text-[11px] text-agua-900/50">Garrafa vendida em dose: quanto rende a garrafa inteira.</p>
                </div>
                {editarProduto && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="ativo" defaultChecked={editarProduto.ativo} className="h-4 w-4 accent-agua-600" /> Ainda vende este produto
                  </label>
                )}
              </div>
            </Formulario>
            {editarProduto && <Link href={q({})} className="mt-3 inline-block text-xs text-agua-600 underline">Cancelar edição</Link>}

            {produtos.length > 0 && (
              <details className="mt-5 border-t border-black/5 pt-4" open={Boolean(editarProduto)}>
                <summary className="cursor-pointer list-none text-sm font-medium text-agua-600">Produtos cadastrados ({produtos.length})</summary>
                <ul className="mt-2 divide-y divide-black/5 text-sm">
                  {produtos.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-2 py-2">
                      <span className={`min-w-0 truncate ${x.ativo ? "" : "text-agua-900/40 line-through"}`}>{x.nome} <span className="text-xs text-agua-900/45">{x.unidade}{x.preco_venda !== null ? ` · ${brl(x.preco_venda)}` : ""}</span></span>
                      <Link href={`${q({ produto: String(x.id) })}#produto`} className="shrink-0 text-xs font-medium text-agua-600">Editar</Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        </div>
      )}
    </>
  );
}
