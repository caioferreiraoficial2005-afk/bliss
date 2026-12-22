import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, dataBR, diasAte, hojeISO, mesAtualISO, mesLongo, textoVencimento } from "@/lib/formato";
import { CATEGORIAS_DESPESA_FIXAS, TIPOS_DESPESA, type TipoDespesa } from "@/lib/categorias";
import { Titulo, Vazio } from "@/components/ui";
import { BotaoAcao, Formulario } from "@/components/formularios";
import { CopiarCodigo } from "@/components/copiar";
import { marcarPaga, salvarDespesa } from "../despesas/actions";
import { pagarFolhaDoMes } from "../folha/actions";

export const metadata = { title: "Contas a pagar" };

type Conta = {
  id: number; competencia: string; tipo: TipoDespesa; categoria: string; fornecedor: string | null;
  descricao: string | null; valor: number; vencimento: string | null; codigo_barras: string | null; anexo_path: string | null;
};
type LinhaFolha = { competencia: string; salario: number; hora_extra: number; outros: number };

export default async function APagar() {
  const s = await exigir("admin", "gerente", "contador");
  const podeEditar = s.papel !== "contador";
  const veFolha = s.papel === "admin" || s.papel === "contador";

  const supabase = await criarCliente();
  const [{ data: c }, { data: f }, { data: cats }] = await Promise.all([
    supabase
      .from("despesas")
      .select("id, competencia, tipo, categoria, fornecedor, descricao, valor, vencimento, codigo_barras, anexo_path")
      .is("excluido_em", null)
      .is("pago_em", null)
      .order("vencimento", { nullsFirst: false })
      .order("competencia"),
    veFolha
      ? supabase.from("folha").select("competencia, salario, hora_extra, outros").is("excluido_em", null).is("pago_em", null)
      : Promise.resolve({ data: [] as LinhaFolha[] }),
    supabase.from("despesas").select("categoria").is("excluido_em", null).limit(1000),
  ]);
  const contas = (c ?? []) as Conta[];
  const categorias = [...new Set([...(cats ?? []).map((x) => x.categoria), ...CATEGORIAS_DESPESA_FIXAS])].sort();

  const folhas = Object.entries(
    ((f ?? []) as LinhaFolha[]).reduce<Record<string, { total: number; pessoas: number }>>((a, x) => {
      const k = x.competencia.slice(0, 7);
      a[k] ??= { total: 0, pessoas: 0 };
      a[k].total += Number(x.salario) + Number(x.hora_extra) + Number(x.outros);
      a[k].pessoas += 1;
      return a;
    }, {}),
  ).sort();

  const grupos = [
    { titulo: "Vencidas", cor: "text-coral-600", itens: contas.filter((x) => x.vencimento && diasAte(x.vencimento) < 0) },
    { titulo: "Vencem nos próximos 7 dias", cor: "text-agua-900", itens: contas.filter((x) => x.vencimento && diasAte(x.vencimento) >= 0 && diasAte(x.vencimento) <= 7) },
    { titulo: "Depois", cor: "text-agua-900", itens: contas.filter((x) => x.vencimento && diasAte(x.vencimento) > 7) },
    { titulo: "Sem vencimento (previsão do mês)", cor: "text-agua-900", itens: contas.filter((x) => !x.vencimento) },
  ];
  const soma = (l: Conta[]) => l.reduce((a, x) => a + Number(x.valor), 0);
  const totalFolha = folhas.reduce((a, [, v]) => a + v.total, 0);
  const total = soma(contas) + totalFolha;

  return (
    <>
      <Titulo titulo="Contas a pagar" sub="Boletos e contas que ainda não foram pagos" />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className={`rounded-3xl p-5 ${grupos[0].itens.length ? "bg-coral-500/10" : "bg-areia-100"}`}>
          <p className="text-sm font-medium text-agua-900/55">Vencidas</p>
          <p className={`num mt-1 text-2xl font-semibold tracking-tight ${grupos[0].itens.length ? "text-coral-600" : ""}`}>{brl(soma(grupos[0].itens))}</p>
          <p className="mt-1 text-xs text-agua-900/55">{grupos[0].itens.length} {grupos[0].itens.length === 1 ? "conta" : "contas"}</p>
        </div>
        <div className="rounded-3xl bg-areia-100 p-5">
          <p className="text-sm font-medium text-agua-900/55">Vencem em 7 dias</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(soma(grupos[1].itens))}</p>
          <p className="mt-1 text-xs text-agua-900/55">{grupos[1].itens.length} {grupos[1].itens.length === 1 ? "conta" : "contas"}</p>
        </div>
        <div className="rounded-3xl bg-agua-900 p-5 text-white">
          <p className="text-sm font-medium text-white/55">Total a pagar</p>
          <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(total)}</p>
          <p className="mt-1 text-xs text-white/60">{veFolha && totalFolha > 0 ? `inclui ${brl(totalFolha)} de folha` : "contas e boletos"}</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <section className="space-y-6">
          {veFolha && folhas.length > 0 && (
            <div className="cartao p-5">
              <h2 className="mb-3 font-semibold text-agua-900">Folha a pagar</h2>
              <ul className="divide-y divide-black/5">
                {folhas.map(([mes, v]) => (
                  <li key={mes} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">Folha de {mesLongo(mes)}</p>
                      <p className="text-xs text-agua-900/55">{v.pessoas} {v.pessoas === 1 ? "pessoa" : "pessoas"} · <Link className="text-agua-600 underline" href={`/folha?mes=${mes}`}>ver</Link></p>
                    </div>
                    <div className="flex items-center gap-3">
                      <p className="num font-semibold">{brl(v.total)}</p>
                      {s.papel === "admin" && (
                        <BotaoAcao acao={pagarFolhaDoMes} campos={{ mes }} rotulo="Paguei" className="rounded-full bg-agua-600 px-3.5 py-2 text-xs font-medium text-white" confirmar={`Marcar como paga a folha de ${mesLongo(mes)}?`} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {grupos.filter((g) => g.itens.length).map((g) => (
            <div key={g.titulo} className="cartao p-5">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className={`font-semibold ${g.cor}`}>{g.titulo}</h2>
                <span className="num text-sm font-semibold text-agua-900/70">{brl(soma(g.itens))}</span>
              </div>
              <ul className="divide-y divide-black/5">
                {g.itens.map((x) => (
                  <li key={x.id} className="py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{x.fornecedor ?? x.descricao ?? x.categoria}</p>
                        <p className="truncate text-xs text-agua-900/55">
                          {x.categoria} · {TIPOS_DESPESA[x.tipo].toLowerCase()} · mês {x.competencia.slice(5, 7)}/{x.competencia.slice(0, 4)}
                          {x.fornecedor && x.descricao ? ` · ${x.descricao}` : ""}
                        </p>
                        {x.vencimento && (
                          <p className={`mt-0.5 text-xs font-medium ${diasAte(x.vencimento) < 0 ? "text-coral-600" : diasAte(x.vencimento) <= 2 ? "text-sol-500" : "text-agua-900/60"}`}>
                            {dataBR(x.vencimento)} · {textoVencimento(x.vencimento)}
                          </p>
                        )}
                      </div>
                      <p className="num shrink-0 font-semibold">{brl(x.valor)}</p>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {podeEditar && <BotaoAcao acao={marcarPaga} campos={{ id: String(x.id) }} rotulo="Paguei" className="rounded-full bg-agua-600 px-3.5 py-2 text-xs font-medium text-white" />}
                      {x.codigo_barras && <CopiarCodigo codigo={x.codigo_barras} />}
                      {x.anexo_path && <a className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/despesas/nota/${x.id}`} target="_blank" rel="noopener noreferrer">Ver boleto</a>}
                      {podeEditar && <Link className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5" href={`/despesas?mes=${x.competencia.slice(0, 7)}&editar=${x.id}#form`}>Editar</Link>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {contas.length === 0 && folhas.length === 0 && <div className="cartao"><Vazio>Nenhuma conta a pagar. Tudo em dia.</Vazio></div>}
        </section>

        {podeEditar && (
          <aside className="cartao h-fit p-5">
            <h2 className="mb-3 font-semibold text-agua-900">Lançar boleto ou conta</h2>
            <Formulario acao={salvarDespesa} rotuloBotao="Lançar conta a pagar">
              <input type="hidden" name="situacao" value="apagar" />
              <div className="grid gap-3">
                <div>
                  <label className="rotulo">Fornecedor</label>
                  <input name="fornecedor" maxLength={120} className="campo" placeholder="Equatorial, Unimed…" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="rotulo">Valor (R$)</label>
                    <input name="valor" inputMode="decimal" required placeholder="0,00" className="campo num" />
                  </div>
                  <div>
                    <label className="rotulo">Vencimento</label>
                    <input type="date" name="vencimento" required defaultValue={hojeISO()} className="campo" />
                  </div>
                </div>
                <div>
                  <label className="rotulo">Categoria</label>
                  <input name="categoria" list="categorias-pagar" required maxLength={60} placeholder="ENERGIA ELÉTRICA…" className="campo" />
                  <datalist id="categorias-pagar">{categorias.map((x) => <option key={x} value={x} />)}</datalist>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="rotulo">Tipo</label>
                    <select name="tipo" defaultValue="fixa" className="campo">
                      <option value="fixa">Fixa (conta do mês)</option>
                      <option value="variavel">Variável (compra)</option>
                      <option value="investimento">Investimento</option>
                    </select>
                  </div>
                  <div>
                    <label className="rotulo">Mês da despesa</label>
                    <input type="month" name="competencia" required defaultValue={mesAtualISO()} className="campo" />
                  </div>
                </div>
                <div>
                  <label className="rotulo">Descrição</label>
                  <input name="descricao" maxLength={200} className="campo" />
                </div>
                <div>
                  <label className="rotulo">Código de barras (opcional)</label>
                  <input name="codigo_barras" inputMode="numeric" maxLength={70} className="campo num text-xs" />
                </div>
                <div>
                  <label className="rotulo">Arquivo do boleto (opcional)</label>
                  <input type="file" name="anexo" accept=".pdf,image/jpeg,image/png,image/webp" className="campo file:mr-2 file:rounded-lg file:border-0 file:bg-agua-50 file:px-2 file:py-1 file:text-agua-700" />
                </div>
              </div>
            </Formulario>
          </aside>
        )}
      </div>
    </>
  );
}
