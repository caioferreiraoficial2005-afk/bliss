import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, dataBR, hojeISO } from "@/lib/formato";
import { resumoSaldo, type Conferencia } from "@/lib/saldo";
import { Titulo, Vazio } from "@/components/ui";
import { BotaoRemover, Formulario } from "@/components/formularios";
import { removerSaldo, salvarConta, salvarSaldos } from "./actions";

export const metadata = { title: "Banco e caixa" };

const bateu = (d: number) => Math.abs(d) < 1;

export default async function Banco({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir("admin", "contador");
  const admin = s.papel === "admin";
  const p = await searchParams;
  const supabase = await criarCliente();
  const r = await resumoSaldo(supabase);

  const hoje = hojeISO();
  const dia = p.dia && /^\d{4}-\d{2}-\d{2}$/.test(p.dia) && p.dia <= hoje ? p.dia : hoje;
  const doDia = r.conferencias.find((c) => c.data === dia);
  const editarConta = p.conta ? r.contas.find((c) => c.id === Number(p.conta)) : undefined;
  const ult = r.conferencias[0]?.anterior;

  return (
    <>
      <Titulo titulo="Banco e caixa" sub="Quanto tem em cada conta, conferido com o que o sistema calcula" />

      {/* Resumo */}
      {r.ultima && r.hoje ? (
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl bg-agua-900 p-5 text-white">
            <p className="text-sm font-medium text-white/55">Previsto hoje pelo sistema</p>
            <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(r.hoje.previsto)}</p>
            <p className="mt-1 text-xs text-white/60">
              Saldo de {dataBR(r.ultima.data).slice(0, 5)} + {brl(r.hoje.entrou)} que entrou − {brl(r.hoje.saiu)} pago
            </p>
          </div>
          <div className="rounded-3xl bg-areia-100 p-5">
            <p className="text-sm font-medium text-agua-900/55">Último saldo informado</p>
            <p className="num mt-1 text-2xl font-semibold tracking-tight">{brl(r.ultima.total)}</p>
            <p className={`mt-1 text-xs ${r.ultima.faltando.length ? "font-medium text-sol-500" : "text-agua-900/55"}`}>
              em {dataBR(r.ultima.data)}
              {r.ultima.faltando.length ? ` · falta ${r.ultima.faltando.map((x) => x.nome).join(", ")}` : ` · ${r.ultima.linhas.length} contas`}
            </p>
          </div>
          <div className={`rounded-3xl p-5 ${!ult || ult.incompleta ? "bg-areia-100" : bateu(ult.diferenca) ? "bg-verde-500/10" : "bg-sol-400/15"}`}>
            <p className="text-sm font-medium text-agua-900/55">Última conferência</p>
            {!ult ? (
              <p className="mt-2 text-sm text-agua-900/60">Informe o saldo de novo daqui a alguns dias para o sistema comparar.</p>
            ) : ult.incompleta ? (
              <p className="mt-2 text-sm text-agua-900/60">Não dá para comparar: alguma conta ficou sem valor em um dos dias. Informe todas as contas.</p>
            ) : (
              <>
                <p className={`num mt-1 text-2xl font-semibold tracking-tight ${bateu(ult.diferenca) ? "text-verde-600" : ult.diferenca < 0 ? "text-coral-600" : ""}`}>
                  {bateu(ult.diferenca) ? "Bateu" : `${ult.diferenca > 0 ? "+" : "−"}${brl(Math.abs(ult.diferenca))}`}
                </p>
                <p className="mt-1 text-xs text-agua-900/55">
                  {bateu(ult.diferenca) ? "O dinheiro bate com o sistema." : ult.diferenca < 0 ? "Tem menos do que o sistema esperava." : "Tem mais do que o sistema esperava."}
                </p>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="cartao mb-4 p-5 text-sm text-agua-900/70">
          Informe quanto tem hoje em cada conta. A partir daí o sistema soma o que entra (faturamento) e tira o que é pago (despesas e folha marcadas como pagas), e na próxima vez que vocês informarem o saldo ele mostra se bateu.
        </div>
      )}

      {/* Saldo por conta */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {r.porConta.map(({ conta, valor, data }) => (
          <div key={conta.id} className={`rounded-2xl p-4 ring-1 ${valor === null ? "bg-sol-400/10 ring-sol-400/30" : "bg-white ring-black/5"}`}>
            <p className="truncate text-xs font-medium text-agua-900/55">{conta.nome}</p>
            <p className="num mt-1 text-lg font-semibold tracking-tight">{valor === null ? "—" : brl(valor)}</p>
            <p className="text-[11px] text-agua-900/45">{data ? `em ${dataBR(data).slice(0, 5)}` : "ainda não informado"}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        {/* Histórico das conferências */}
        <section className="space-y-4">
          {r.conferencias.length === 0 && <div className="cartao"><Vazio>Nenhum saldo informado ainda.</Vazio></div>}
          {r.conferencias.map((c) => <CartaoDia key={c.data} c={c} admin={admin} />)}
          {r.conferencias.length > 1 && (
            <p className="px-1 text-xs text-agua-900/50">
              Diferença costuma ser: venda no cartão que ainda não caiu, taxa da maquininha, dinheiro tirado do caixa para depositar, conta paga que não foi marcada como paga, ou algo que não foi lançado.
            </p>
          )}
        </section>

        {admin && (
          <aside className="space-y-6">
            <section id="form" className="cartao h-fit scroll-mt-24 p-5">
              <h2 className="mb-1 font-semibold">{doDia ? `Saldo de ${dataBR(dia)}` : "Informar saldo"}</h2>
              <p className="mb-3 text-xs text-agua-900/55">Como estava no fim do dia. Em branco = não mexe naquela conta.</p>
              <Formulario acao={salvarSaldos} rotuloBotao="Salvar saldo" limparAoSalvar={false} chave={`${dia}:${JSON.stringify(doDia?.linhas ?? [])}`}>
                <div className="grid gap-3">
                  <div>
                    <label className="rotulo">Dia</label>
                    <input type="date" name="data" required defaultValue={dia} max={hoje} className="campo" />
                  </div>
                  {r.ativas.map((conta) => {
                    const atual = doDia?.linhas.find((x) => x.contaId === conta.id);
                    return (
                      <div key={conta.id} className="grid grid-cols-[1fr_140px] items-center gap-2">
                        <label htmlFor={`valor_${conta.id}`} className="truncate text-sm font-medium">{conta.nome}</label>
                        <input id={`valor_${conta.id}`} name={`valor_${conta.id}`} inputMode="decimal" placeholder="R$" defaultValue={atual ? String(atual.valor).replace(".", ",") : ""} className="campo num" />
                      </div>
                    );
                  })}
                  <div>
                    <label className="rotulo">Observação</label>
                    <input name="observacao" maxLength={200} className="campo" placeholder="opcional" defaultValue={doDia?.linhas[0]?.observacao ?? ""} />
                  </div>
                </div>
              </Formulario>
              {doDia && <Link href="/banco#form" className="mt-3 inline-block text-xs text-agua-600 underline">Informar outro dia</Link>}
            </section>

            {/* Contas */}
            <section id="contas" className="cartao h-fit scroll-mt-24 p-5">
              <h2 className="mb-3 font-semibold">{editarConta ? "Editar conta" : "Contas"}</h2>
              {!editarConta && (
                <ul className="mb-4 divide-y divide-black/5 text-sm">
                  {r.contas.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-2 py-2">
                      <span className={x.ativa ? "" : "text-agua-900/40 line-through"}>
                        {x.nome} <span className="text-xs text-agua-900/45">{x.tipo === "especie" ? "espécie" : "banco"}</span>
                      </span>
                      <Link href={`/banco?conta=${x.id}#contas`} className="text-xs font-medium text-agua-600">Editar</Link>
                    </li>
                  ))}
                </ul>
              )}
              <Formulario acao={salvarConta} rotuloBotao={editarConta ? "Salvar conta" : "Adicionar conta"} limparAoSalvar={!editarConta} chave={editarConta ? JSON.stringify(editarConta) : "nova"}>
                {editarConta && <input type="hidden" name="id" value={editarConta.id} />}
                <div className="grid grid-cols-[1fr_120px] gap-2">
                  <input name="nome" required maxLength={60} defaultValue={editarConta?.nome ?? ""} placeholder="Nova conta (ex.: Sicoob)" className="campo" aria-label="Nome da conta" />
                  <select name="tipo" defaultValue={editarConta?.tipo ?? "banco"} className="campo" aria-label="Tipo da conta">
                    <option value="banco">Banco</option>
                    <option value="especie">Espécie</option>
                  </select>
                </div>
                {editarConta && (
                  <label className="mt-3 flex items-center gap-2 text-sm">
                    <input type="checkbox" name="ativa" defaultChecked={editarConta.ativa} className="h-4 w-4 accent-agua-600" /> Conta em uso
                  </label>
                )}
              </Formulario>
              {editarConta && <Link href="/banco#contas" className="mt-3 inline-block text-xs text-agua-600 underline">Cancelar</Link>}
            </section>
          </aside>
        )}
      </div>
    </>
  );
}

function CartaoDia({ c, admin }: { c: Conferencia; admin: boolean }) {
  return (
    <div className="cartao p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">{dataBR(c.data)}</h2>
        <div className="flex items-baseline gap-3">
          {admin && <Link href={`/banco?dia=${c.data}#form`} className="text-xs font-medium text-agua-600">Editar</Link>}
          <p className="num text-lg font-semibold">{brl(c.total)}</p>
        </div>
      </div>
      <ul className="mt-2 divide-y divide-black/5 text-sm">
        {c.linhas.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 truncate text-agua-900/70">{x.nome}</span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="num font-medium">{brl(x.valor)}</span>
              {admin && <BotaoRemover acao={removerSaldo} id={x.id} />}
            </span>
          </li>
        ))}
        {c.faltando.map((x) => (
          <li key={`f${x.id}`} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 truncate text-agua-900/70">{x.nome}</span>
            {admin ? (
              <Link href={`/banco?dia=${c.data}#form`} className="text-xs font-medium text-sol-500 underline">não informado · informar</Link>
            ) : (
              <span className="text-xs text-sol-500">não informado</span>
            )}
          </li>
        ))}
      </ul>
      {c.linhas[0]?.observacao && <p className="mt-1 text-xs text-agua-900/45">{c.linhas[0].observacao}</p>}
      {c.anterior && (
        <div className="mt-3 rounded-2xl bg-white p-3 text-xs text-agua-900/65 ring-1 ring-black/5">
          Desde {dataBR(c.anterior.data).slice(0, 5)}: entrou <b className="num">{brl(c.anterior.entrou)}</b>, foi pago <b className="num">{brl(c.anterior.saiu)}</b>.
          O sistema esperava <b className="num">{brl(c.anterior.previsto)}</b>.{" "}
          {c.anterior.incompleta ? (
            <b className="text-sol-500">Comparação incompleta: falta alguma conta em um dos dias.</b>
          ) : bateu(c.anterior.diferenca) ? (
            <b className="text-verde-600">Bateu.</b>
          ) : (
            <b className={c.anterior.diferenca < 0 ? "text-coral-600" : "text-agua-900"}>
              Diferença de {c.anterior.diferenca > 0 ? "+" : "−"}{brl(Math.abs(c.anterior.diferenca))}.
            </b>
          )}
        </div>
      )}
    </div>
  );
}
