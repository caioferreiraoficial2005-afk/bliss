import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { brl, dataBR, hojeISO } from "@/lib/formato";
import { resumoSaldo } from "@/lib/saldo";
import { Titulo, Vazio } from "@/components/ui";
import { BotaoRemover, Formulario } from "@/components/formularios";
import { removerSaldo, salvarSaldos } from "./actions";

export const metadata = { title: "Banco e caixa" };

const CONTAS_PADRAO = ["Banco", "Caixa (dinheiro)"];

export default async function Banco() {
  const s = await exigir("admin", "contador");
  const admin = s.papel === "admin";
  const supabase = await criarCliente();
  const r = await resumoSaldo(supabase);

  // Contas que já apareceram (na ordem do último saldo) + as padrão, sem repetir.
  const nomes: string[] = [];
  for (const c of [...(r.ultima?.contas.map((x) => x.conta) ?? []), ...r.conferencias.flatMap((x) => x.contas.map((y) => y.conta)), ...CONTAS_PADRAO]) {
    if (!nomes.some((x) => x.toLowerCase() === c.toLowerCase())) nomes.push(c);
  }
  const contasForm = r.conferencias.length ? nomes.filter((n) => r.conferencias.some((c) => c.contas.some((x) => x.conta.toLowerCase() === n.toLowerCase()))) : CONTAS_PADRAO;
  const ultimaDif = r.conferencias[0]?.anterior?.diferenca;

  return (
    <>
      <Titulo titulo="Banco e caixa" sub="Quanto tem de verdade, conferido com o que o sistema calcula" />

      {r.ultima && r.hoje ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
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
            <p className="mt-1 text-xs text-agua-900/55">em {dataBR(r.ultima.data)} · {r.ultima.contas.length} {r.ultima.contas.length === 1 ? "conta" : "contas"}</p>
          </div>
          <div className={`rounded-3xl p-5 ${ultimaDif === undefined ? "bg-areia-100" : Math.abs(ultimaDif) < 1 ? "bg-verde-500/10" : "bg-sol-400/15"}`}>
            <p className="text-sm font-medium text-agua-900/55">Diferença na última conferência</p>
            {ultimaDif === undefined ? (
              <p className="mt-2 text-sm text-agua-900/60">Informe o saldo de novo daqui a alguns dias para o sistema comparar.</p>
            ) : (
              <>
                <p className={`num mt-1 text-2xl font-semibold tracking-tight ${Math.abs(ultimaDif) < 1 ? "text-verde-600" : ultimaDif < 0 ? "text-coral-600" : ""}`}>
                  {Math.abs(ultimaDif) < 1 ? "Bateu" : `${ultimaDif > 0 ? "+" : "−"}${brl(Math.abs(ultimaDif))}`}
                </p>
                <p className="mt-1 text-xs text-agua-900/55">{Math.abs(ultimaDif) < 1 ? "O banco bate com o sistema." : ultimaDif < 0 ? "Tem menos no banco do que o sistema esperava." : "Tem mais no banco do que o sistema esperava."}</p>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="cartao mb-6 p-5 text-sm text-agua-900/70">
          Informe quanto tem hoje no banco e no caixa. A partir daí o sistema soma o que entra (faturamento) e tira o que é pago (despesas e folha marcadas como pagas), e na próxima vez que você informar o saldo ele mostra se bateu.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <section className="space-y-4">
          {r.conferencias.length === 0 && <div className="cartao"><Vazio>Nenhum saldo informado ainda.</Vazio></div>}
          {r.conferencias.map((c) => (
            <div key={c.data} className="cartao p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{dataBR(c.data)}</h2>
                <p className="num text-lg font-semibold">{brl(c.total)}</p>
              </div>
              <ul className="mt-2 divide-y divide-black/5 text-sm">
                {c.contas.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate text-agua-900/70">{x.conta}{x.observacao ? <span className="text-agua-900/40"> · {x.observacao}</span> : null}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="num font-medium">{brl(x.valor)}</span>
                      {admin && <BotaoRemover acao={removerSaldo} id={x.id} />}
                    </span>
                  </li>
                ))}
              </ul>
              {c.anterior && (
                <div className="mt-3 rounded-2xl bg-white p-3 text-xs text-agua-900/65 ring-1 ring-black/5">
                  Desde {dataBR(c.anterior.data).slice(0, 5)}: entrou <b className="num">{brl(c.anterior.entrou)}</b>, foi pago <b className="num">{brl(c.anterior.saiu)}</b>.
                  O sistema esperava <b className="num">{brl(c.anterior.previsto)}</b>.{" "}
                  {Math.abs(c.anterior.diferenca) < 1 ? (
                    <b className="text-verde-600">Bateu.</b>
                  ) : (
                    <b className={c.anterior.diferenca < 0 ? "text-coral-600" : "text-agua-900"}>
                      Diferença de {c.anterior.diferenca > 0 ? "+" : "−"}{brl(Math.abs(c.anterior.diferenca))}.
                    </b>
                  )}
                </div>
              )}
            </div>
          ))}
          {r.conferencias.length > 1 && (
            <p className="px-1 text-xs text-agua-900/50">
              Diferença costuma ser: venda no cartão que ainda não caiu no banco, taxa da maquininha, conta paga que não foi marcada como paga, ou algo que não foi lançado.
            </p>
          )}
        </section>

        {admin && (
          <aside className="cartao h-fit p-5">
            <h2 className="mb-1 font-semibold">Informar saldo</h2>
            <p className="mb-3 text-xs text-agua-900/55">Como estava no fim do dia. Deixe em branco a conta que não quiser informar.</p>
            <Formulario acao={salvarSaldos} rotuloBotao="Salvar saldo">
              <div className="grid gap-3">
                <div>
                  <label className="rotulo">Dia</label>
                  <input type="date" name="data" required defaultValue={hojeISO()} max={hojeISO()} className="campo" />
                </div>
                {contasForm.map((c, i) => (
                  <div key={c} className="grid grid-cols-[1fr_130px] gap-2">
                    <input name={`conta_${i}`} defaultValue={c} maxLength={60} className="campo" aria-label="Conta" />
                    <input name={`valor_${i}`} inputMode="decimal" placeholder="R$" className="campo num" aria-label={`Saldo de ${c}`} />
                  </div>
                ))}
                <div className="grid grid-cols-[1fr_130px] gap-2">
                  <input name={`conta_${contasForm.length}`} maxLength={60} placeholder="Outra conta (ex.: Sicoob)" className="campo" aria-label="Outra conta" />
                  <input name={`valor_${contasForm.length}`} inputMode="decimal" placeholder="R$" className="campo num" aria-label="Saldo da outra conta" />
                </div>
                <div>
                  <label className="rotulo">Observação</label>
                  <input name="observacao" maxLength={200} className="campo" placeholder="opcional" />
                </div>
              </div>
            </Formulario>
          </aside>
        )}
      </div>
    </>
  );
}
